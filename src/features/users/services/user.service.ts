import crypto from "crypto";
import bcrypt from "bcryptjs";
import type { NextRequest } from "next/server";
import { db } from "@/lib/db/prisma";
import { ApiError } from "@/lib/api/api-error";
import { userRepository } from "../repositories/user.repository";
import { otpRepository } from "@/features/auth/repositories/otp.repository";
import { verifyEmailVerificationToken } from "@/lib/auth/jwt";
import {
  normalizeIndianMobile,
  mobileLookupVariants,
  PHONE_ALREADY_REGISTERED_MESSAGE,
} from "@/lib/phone";
import type { GetUserParams, CreateUserInput, UpdateUserInput } from "../types";
import type { RegisterInput } from "../validations/user.schema";
import { customerAssignmentService } from "@/features/agents/services/customer-assignment.service";
import { REFERRAL_AGENT_COOKIE } from "@/lib/referral/cookie";
import {
  inferOrderPaymentMethod,
  resolveDeliveredAt,
} from "@/features/orders/repositories/order.repository";
import { formatStoreDate, getReturnWindow } from "@/features/returns/lib/policy";

type UserLifecycleAction = "delete" | "deactivate" | "ban";

const IN_PROGRESS_ORDER_STATUSES = [
  "pending",
  "confirmed",
  "processing",
  "packed",
  "shipped",
  "out_for_delivery",
] as const;

const IN_PROGRESS_RETURN_STATUSES = [
  "return_requested",
  "under_review",
  "approved",
  "pickup_scheduled",
  "picked_up",
  "shipped_by_customer",
  "received",
  "qc_failed",
  "returning_to_customer",
  "returned_to_customer",
  "refund_pending",
] as const;

const IN_PROGRESS_REPLACEMENT_STATUSES = [
  "replacement_requested",
  "under_review",
  "approved",
  "pickup_scheduled",
  "picked_up",
  "replacement_processing",
  "replacement_shipped",
] as const;

function lifecycleActionLabel(action: UserLifecycleAction) {
  return action === "delete" ? "delete" : action === "ban" ? "ban" : "deactivate";
}

async function anonymizeDeletedUser(userId: bigint) {
  return db.$transaction(async (tx) => {
    await tx.customerAddress.deleteMany({ where: { userId } });
    await tx.customer_profiles.updateMany({
      where: { user_id: userId },
      data: {
        name: null,
        email: null,
        phone: null,
        is_whatsapp: false,
        whatsapp_no: null,
        dob: null,
        profile_image: null,
        referral_code: null,
        bank_account_holder: null,
        bank_name: null,
        bank_account_number_enc: null,
        bank_account_last4: null,
        bank_ifsc: null,
        is_active: false,
        status: false,
      },
    });
    return tx.user.update({
      where: { id: userId },
      data: {
        name: "Deleted user",
        email: null,
        phone: null,
        password_hash: null,
        avatar: null,
        referral_code: null,
        status: "inactive",
        is_active: false,
        deleted_at: new Date(),
      },
    });
  });
}

async function assertUserLifecycleAllowed(userId: bigint, action: UserLifecycleAction) {
  const actionLabel = lifecycleActionLabel(action);

  const activeOrder = await db.order.findFirst({
    where: {
      userId,
      order_status: { in: [...IN_PROGRESS_ORDER_STATUSES] },
    },
    select: { orderNumber: true },
  });
  if (activeOrder) {
    throw ApiError.badRequest(
      `Can't ${actionLabel} this user while order ${activeOrder.orderNumber} is in progress.`
    );
  }

  const deliveredOrders = await db.order.findMany({
    where: { userId, order_status: "delivered" },
    select: {
      orderNumber: true,
      order_status: true,
      payment_status: true,
      delivered_at: true,
      updatedAt: true,
      bank_account_holder: true,
      notes: true,
      order_source: true,
      order_status_history: {
        where: { status: "delivered" },
        select: { status: true, note: true, created_at: true },
      },
      payments: {
        select: {
          status: true,
          payment_methods: { select: { code: true } },
        },
      },
    },
  });

  for (const order of deliveredOrders) {
    const paymentMethod = inferOrderPaymentMethod(order);
    if (
      paymentMethod === "COD" &&
      !["paid", "refunded", "partial_refund"].includes(order.payment_status)
    ) {
      throw ApiError.badRequest(
        `Can't ${actionLabel} this user while COD payment for delivered order ${order.orderNumber} is still pending.`
      );
    }

    const returnWindow = getReturnWindow(
      order.order_status,
      resolveDeliveredAt(order)
    );
    if (returnWindow.eligible) {
      const deadline = returnWindow.deadline
        ? ` until ${formatStoreDate(returnWindow.deadline)}`
        : "";
      throw ApiError.badRequest(
        `Can't ${actionLabel} this user while the return period for order ${order.orderNumber} is open${deadline}.`
      );
    }
  }

  const activeReturn = await db.return_requests.findFirst({
    where: { user_id: userId, status: { in: [...IN_PROGRESS_RETURN_STATUSES] } },
    select: { return_number: true },
  });
  if (activeReturn) {
    const reference = activeReturn.return_number ? ` (${activeReturn.return_number})` : "";
    throw ApiError.badRequest(
      `Can't ${actionLabel} this user while a return${reference} is in progress.`
    );
  }

  const activeReplacement = await db.replacement_requests.findFirst({
    where: { user_id: userId, status: { in: [...IN_PROGRESS_REPLACEMENT_STATUSES] } },
    select: { replacement_number: true },
  });
  if (activeReplacement) {
    const reference = activeReplacement.replacement_number
      ? ` (${activeReplacement.replacement_number})`
      : "";
    throw ApiError.badRequest(
      `Can't ${actionLabel} this user while a replacement${reference} is in progress.`
    );
  }

  const activeRefund = await db.order.findFirst({
    where: {
      userId,
      refunds: { some: { status: { in: ["initiated", "processing"] } } },
    },
    select: { orderNumber: true },
  });
  if (activeRefund) {
    throw ApiError.badRequest(
      `Can't ${actionLabel} this user while a refund for order ${activeRefund.orderNumber} is being processed.`
    );
  }

  // A canceled online order may still have money owed to the customer. COD
  // cancellations have no customer payment to refund and remain eligible.
  const cancelledOrders = await db.order.findMany({
    where: { userId, order_status: "cancelled" },
    select: {
      orderNumber: true,
      payments: {
        select: {
          amount: true,
          status: true,
          payment_methods: { select: { code: true } },
          refunds: { select: { amount: true, status: true } },
        },
      },
    },
  });

  for (const order of cancelledOrders) {
    const hasUnresolvedOnlineRefund = order.payments.some((payment) => {
      const isCod = payment.payment_methods.code.trim().toUpperCase() === "COD";
      if (isCod || payment.status !== "success") return false;

      const completedRefund = payment.refunds
        .filter((refund) => refund.status === "completed")
        .reduce((sum, refund) => sum + Number(refund.amount), 0);

      return completedRefund < Number(payment.amount);
    });

    if (hasUnresolvedOnlineRefund) {
      throw ApiError.badRequest(
        `Can't ${actionLabel} this user while a refund for canceled online order ${order.orderNumber} is pending.`
      );
    }
  }
}

export const userService = {
  async getUsers(params: GetUserParams = {}) {
    return userRepository.findAll(params);
  },

  async getUser(id: string | number | bigint) {
    const user = await userRepository.findById(id);
    if (!user) {
      throw ApiError.notFound("User not found");
    }
    return user;
  },

  async createUser(data: CreateUserInput) {
    const existingUser = await userRepository.findByEmail(data.email);
    if (existingUser) {
      throw ApiError.conflict("An account with this email already exists");
    }

    if (data.phone) {
      const existingPhone = await userRepository.findByPhone(data.phone);
      if (existingPhone) {
        throw ApiError.conflict("An account with this phone number already exists");
      }
    }

    const hashedPassword = await bcrypt.hash(data.password, 12);
    const assignedRoleId = data.roleId ? BigInt(data.roleId) : BigInt(3);

    return userRepository.create({
      uuid: crypto.randomUUID(),
      name: data.name,
      email: data.email,
      password_hash: hashedPassword,
      phone: data.phone ?? undefined,
      role: { connect: { id: assignedRoleId } },
      status: (data.status as "active" | "inactive" | "banned") ?? "active",
    });
  },

  async registerUserWithToken(data: RegisterInput, request?: NextRequest) {
    const registrationEmail = data.email.toLowerCase().trim();
    const name = (data.fullName || data.name || "").trim();
    const rawPhone = (data.mobileNumber || data.phone || "").trim();
    const phone = rawPhone ? normalizeIndianMobile(rawPhone) ?? rawPhone : "";

    if (!data.emailVerificationToken) {
      throw ApiError.badRequest("Email verification is required");
    }

    // 1. Verify token signature, purpose (EMAIL_VERIFICATION), and expiry
    const tokenPayload = verifyEmailVerificationToken(data.emailVerificationToken);

    // 2. Verify token email matches registration email
    if (tokenPayload.email !== registrationEmail) {
      throw ApiError.badRequest("Email verification token does not match registration email");
    }

    // 3. Perform atomic registration & single-use token consumption in a transaction
    try {
    return await db.$transaction(async (tx) => {
      // Check token record in DB for single-use state
      const tokenRecord = await otpRepository.findValidUnusedVerificationTokenRecord(
        registrationEmail,
        tokenPayload.jti,
        tx
      );

      if (!tokenRecord || tokenRecord.is_token_used) {
        throw ApiError.badRequest(
          "Invalid, expired, or already used verification token. Please verify email again."
        );
      }

      // Check duplicate email
      const existingUser = await tx.user.findFirst({
        where: { email: registrationEmail },
      });
      if (existingUser) {
        throw ApiError.conflict("This email address is already registered. Please login instead.");
      }

      // Check duplicate phone
      if (phone) {
        const existingPhone = await tx.user.findFirst({
          where: { phone: { in: mobileLookupVariants(phone) } },
        });
        if (existingPhone) {
          throw ApiError.conflict(PHONE_ALREADY_REGISTERED_MESSAGE);
        }
      }

      const hashedPassword = await bcrypt.hash(data.password, 12);
      const userUuid = crypto.randomUUID();

      // Create user
      const newUser = await tx.user.create({
        data: {
          uuid: userUuid,
          name,
          email: registrationEmail,
          phone: phone || null,
          password_hash: hashedPassword,
          role: { connect: { id: BigInt(3) } }, // CUSTOMER
          status: "active",
          email_verified_at: new Date(),
        },
      });

      // Create customer profile atomically inside the transaction
      const referralCode = "REF" + userUuid.replace(/-/g, "").slice(0, 8).toUpperCase();
      await tx.customer_profiles.create({
        data: {
          uuid: crypto.randomUUID(),
          user_id: newUser.id,
          name: newUser.name,
          email: newUser.email,
          phone: newUser.phone,
          is_whatsapp: false,
          whatsapp_no: null,
          referral_code: referralCode,
          is_active: true,
          status: true,
        },
      });

      // A referral link/code the visitor carries assigns them to that agent for good (admin-only to change).
      await customerAssignmentService.assignFromReferralCode(
        newUser.id,
        request?.cookies.get(REFERRAL_AGENT_COOKIE)?.value,
        tx
      );

      // Atomically mark verification token as used inside transaction
      await otpRepository.markVerificationTokenUsed(tokenRecord.id, tx);

      return {
        id: userUuid,
        name: newUser.name,
        email: newUser.email,
        phone: newUser.phone,
      };
    });
    } catch (error) {
      // Concurrent registration lost the race on a unique column
      const e = error as { code?: string; meta?: { target?: unknown } };
      if (e?.code === "P2002") {
        const target = String(e.meta?.target ?? "");
        throw ApiError.conflict(
          target.includes("phone")
            ? PHONE_ALREADY_REGISTERED_MESSAGE
            : "This email address is already registered. Please login instead."
        );
      }
      throw error;
    }
  },

  async updateUser(id: string | number | bigint, data: UpdateUserInput) {
    const existing = await userRepository.findById(id);
    if (!existing) {
      throw ApiError.notFound("User not found");
    }

    if (data.email && data.email !== existing.email) {
      const emailExists = await userRepository.findByEmail(data.email);
      if (emailExists) {
        throw ApiError.conflict("An account with this email already exists");
      }
    }

    if (data.phone && data.phone !== existing.phone) {
      const phoneExists = await userRepository.findByPhone(data.phone);
      if (phoneExists && phoneExists.uuid !== existing.uuid && Number(phoneExists.id) !== Number(existing.internalId)) {
        throw ApiError.conflict("An account with this phone number already exists");
      }
    }

    const updateData: Record<string, unknown> = {};
    if (data.name !== undefined) updateData.name = data.name;
    if (data.email !== undefined) updateData.email = data.email;
    if (data.phone !== undefined) updateData.phone = data.phone;
    if (data.status !== undefined) {
      if (data.status !== existing.status && data.status === "inactive") {
        await assertUserLifecycleAllowed(BigInt(existing.internalId), "deactivate");
      }
      if (data.status !== existing.status && data.status === "banned") {
        await assertUserLifecycleAllowed(BigInt(existing.internalId), "ban");
      }
      updateData.status = data.status;
      if (data.status === "inactive" || data.status === "banned") updateData.is_active = false;
      if (data.status === "active") updateData.is_active = true;
    }
    if (data.roleId !== undefined && data.roleId !== null && !isNaN(Number(data.roleId))) {
      updateData.role = { connect: { id: BigInt(data.roleId) } };
    }

    return userRepository.update(id, updateData as never);
  },

  async deleteUser(id: string | number | bigint) {
    const existing = await userRepository.findById(id);
    if (!existing) {
      throw ApiError.notFound("User not found");
    }

    const userId = BigInt(existing.internalId);
    await assertUserLifecycleAllowed(userId, "delete");

    // Always preserve the user row as an anonymized tombstone so every linked
    // business record and audit trail keeps its original relationship.
    return anonymizeDeletedUser(userId);
  },

  async resetPassword(id: string | number | bigint, password: string) {
    const existing = await userRepository.findById(id);
    if (!existing) {
      throw ApiError.notFound("User not found");
    }

    const hashedPassword = await bcrypt.hash(password, 12);
    return userRepository.resetPassword(id, hashedPassword);
  },

  async toggleStatus(id: string | number | bigint) {
    const existing = await userRepository.findById(id);
    if (!existing) {
      throw ApiError.notFound("User not found");
    }

    const newStatus = existing.status === "active" ? "inactive" : "active";
    return userRepository.update(id, { status: newStatus } as never);
  },
};
