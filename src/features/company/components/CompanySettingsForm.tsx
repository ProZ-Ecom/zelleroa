"use client";

import React, { useState, useEffect } from "react";
import { Building2, Loader2, Save, MapPin, FileText, Mail, Phone, Share2 } from "lucide-react";
import { useCompany, useUpdateCompany } from "../hooks/use-company";
import { Button, Input, Card, Switch, Skeleton, Textarea } from "@/components/ui";
import { usePincodeLookup } from "@/features/addresses/hooks/use-pincode-lookup";
import type { UpdateCompanyInput } from "../types";

function extractWhatsappDigits(raw?: string | null): string {
  const trimmed = raw?.trim() || "";
  if (!trimmed) return "";
  if (trimmed.startsWith("http://") || trimmed.startsWith("https://")) {
    const match = trimmed.match(/wa\.me\/(\d+)/i);
    if (match?.[1]) return match[1].length === 12 && match[1].startsWith("91") ? match[1].slice(2) : match[1];
  }
  return trimmed;
}

export function CompanySettingsForm() {
  const { data: company, isLoading } = useCompany();
  const updateMutation = useUpdateCompany();

  const [formData, setFormData] = useState<UpdateCompanyInput>({
    companyName: "",
    email: "",
    phone: "",
    secondaryPhone: "",
    address: "",
    city: "",
    state: "",
    country: "India",
    pincode: "",
    gstNumber: "",
    panNumber: "",
    isActive: true,
  });

  const [socialLinks, setSocialLinks] = useState({
    instagram: "",
    facebook: "",
    youtube: "",
    whatsapp: "",
    whatsappSecondary: "",
    twitter: "",
  });

  const { isLoading: isPincodeLoading, lookupError: pincodeLookupError, triggerLookup, resetLookup } = usePincodeLookup();

  const handlePincodeChange = (raw: string) => {
    const clean = raw.replace(/\D/g, "").slice(0, 6);
    setFormData((prev) => ({
      ...prev,
      pincode: clean,
      ...(clean.length < 6 ? { city: "", state: "" } : {}),
    }));

    if (clean.length < 6) {
      resetLookup();
      return;
    }

    triggerLookup(clean, {
      onSuccess: ({ city, state }) => {
        setFormData((prev) => ({ ...prev, city, state, country: "India" }));
      },
    });
  };

  useEffect(() => {
    if (company) {
      setFormData({
        companyName: company.companyName || "",
        email: company.email || "",
        phone: company.phone || "",
        secondaryPhone: company.secondaryPhone || "",
        address: company.address || "",
        city: company.city || "",
        state: company.state || "",
        country: company.country || "India",
        pincode: company.pincode || "",
        gstNumber: company.gstNumber || "",
        panNumber: company.panNumber || "",
        isActive: company.isActive ?? true,
      });
      if (company.socialLinks) {
        setSocialLinks({
          instagram: company.socialLinks.instagram || "",
          facebook: company.socialLinks.facebook || "",
          youtube: company.socialLinks.youtube || "",
          whatsapp: extractWhatsappDigits(company.socialLinks.whatsapp),
          whatsappSecondary: extractWhatsappDigits(company.socialLinks.whatsappSecondary),
          twitter: company.socialLinks.twitter || "",
        });
      }
    }
  }, [company]);

  const handleInputChange = (field: keyof UpdateCompanyInput, value: unknown) => {
    setFormData((prev) => ({ ...prev, [field]: value }));
  };

  const handleSocialChange = (field: keyof typeof socialLinks, value: string) => {
    setSocialLinks((prev) => ({ ...prev, [field]: value }));
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();

    const payload: UpdateCompanyInput = {};

    // Helper to compare string fields (handling null vs empty string)
    const getChangedString = (
      newVal: string | undefined | null,
      oldVal: string | undefined | null
    ) => {
      const trimmedNew = (newVal ?? "").trim();
      const trimmedOld = (oldVal ?? "").trim();
      if (trimmedNew !== trimmedOld) {
        return trimmedNew || null;
      }
      return undefined;
    };

    if (formData.companyName !== undefined) {
      const trimmedName = formData.companyName.trim();
      const currentName = (company?.companyName || "").trim();
      if (trimmedName && trimmedName !== currentName) {
        payload.companyName = trimmedName;
      }
    }

    const changedEmail = getChangedString(formData.email, company?.email);
    if (changedEmail !== undefined) payload.email = changedEmail;

    const changedPhone = getChangedString(formData.phone, company?.phone);
    if (changedPhone !== undefined) payload.phone = changedPhone;

    const changedSecondaryPhone = getChangedString(
      formData.secondaryPhone,
      company?.secondaryPhone
    );
    if (changedSecondaryPhone !== undefined) {
      payload.secondaryPhone = changedSecondaryPhone;
    }

    const changedAddress = getChangedString(formData.address, company?.address);
    if (changedAddress !== undefined) payload.address = changedAddress;

    const changedCity = getChangedString(formData.city, company?.city);
    if (changedCity !== undefined) payload.city = changedCity;

    const changedState = getChangedString(formData.state, company?.state);
    if (changedState !== undefined) payload.state = changedState;

    const changedCountry = getChangedString(formData.country, company?.country || "India");
    if (changedCountry !== undefined) payload.country = changedCountry;

    const changedPincode = getChangedString(formData.pincode, company?.pincode);
    if (changedPincode !== undefined) payload.pincode = changedPincode;

    const changedGst = getChangedString(formData.gstNumber, company?.gstNumber);
    if (changedGst !== undefined) payload.gstNumber = changedGst;

    const changedPan = getChangedString(formData.panNumber, company?.panNumber);
    if (changedPan !== undefined) payload.panNumber = changedPan;

    if (
      formData.isActive !== undefined &&
      company?.isActive !== undefined &&
      Boolean(formData.isActive) !== Boolean(company.isActive)
    ) {
      payload.isActive = Boolean(formData.isActive);
    }

    // Check if social links changed
    const currentSocial = company?.socialLinks || {};
    const hasSocialChanged =
      (socialLinks.facebook.trim() || null) !== (currentSocial.facebook?.trim() || null) ||
      (socialLinks.instagram.trim() || null) !== (currentSocial.instagram?.trim() || null) ||
      (socialLinks.youtube.trim() || null) !== (currentSocial.youtube?.trim() || null) ||
      (socialLinks.whatsapp.trim() || null) !==
        (extractWhatsappDigits(currentSocial.whatsapp).trim() || null) ||
      (socialLinks.whatsappSecondary.trim() || null) !==
        (extractWhatsappDigits(currentSocial.whatsappSecondary).trim() || null) ||
      (socialLinks.twitter.trim() || null) !== (currentSocial.twitter?.trim() || null);

    if (hasSocialChanged) {
      payload.socialLinks = {
        facebook: socialLinks.facebook.trim() || null,
        instagram: socialLinks.instagram.trim() || null,
        youtube: socialLinks.youtube.trim() || null,
        whatsapp: socialLinks.whatsapp.trim() || null,
        whatsappSecondary: socialLinks.whatsappSecondary.trim() || null,
        twitter: socialLinks.twitter.trim() || null,
      };
    }

    // If no fields changed, avoid sending an empty/redundant network request
    if (Object.keys(payload).length === 0) {
      return;
    }

    await updateMutation.mutateAsync(payload);
  };

  if (isLoading) {
    return (
      <div className="space-y-6">
        <Skeleton className="h-48 w-full rounded-xl" />
        <Skeleton className="h-64 w-full rounded-xl" />
        <Skeleton className="h-48 w-full rounded-xl" />
      </div>
    );
  }

  const isSaving = updateMutation.isPending;

  return (
    <form onSubmit={handleSubmit} className="space-y-6 mx-auto pb-12">
      {/* 1. General Information */}
      <Card className="p-6 border border-neutral-200 shadow-sm rounded-xl bg-white space-y-6">
        <div className="flex items-center gap-3 pb-4 border-b border-neutral-100">
          <div className="p-2 rounded-lg bg-secondary-50 text-secondary-600">
            <Building2 className="w-5 h-5" />
          </div>
          <div>
            <h2 className="text-lg font-semibold text-neutral-900">General Information</h2>
            <p className="text-sm text-neutral-500">
              Basic company details displayed across customer receipts, footer, and policy pages.
            </p>
          </div>
        </div>

        {/* Basic Fields */}
        <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
          <div className="space-y-1.5">
            <label className="text-sm font-medium text-neutral-700">Company Name *</label>
            <Input
              required
              value={formData.companyName || ""}
              onChange={(e) => handleInputChange("companyName", e.target.value)}
              placeholder="Enter the company name"
            />
          </div>

          <div className="space-y-1.5">
            <label className="text-sm font-medium text-neutral-700 flex items-center gap-1.5">
              <Mail className="w-4 h-4 text-neutral-400" />
              Primary Email
            </label>
            <Input
              type="email"
              value={formData.email || ""}
              onChange={(e) => handleInputChange("email", e.target.value)}
              placeholder="Enter the primary email address"
            />
          </div>

          <div className="space-y-1.5">
            <label className="text-sm font-medium text-neutral-700 flex items-center gap-1.5">
              <Phone className="w-4 h-4 text-neutral-400" />
              Primary Phone / WhatsApp
            </label>
            <Input
              value={formData.phone || ""}
              onChange={(e) => handleInputChange("phone", e.target.value)}
              placeholder="e.g. 8838972425"
            />
            <p className="text-xs text-neutral-400">
              Displayed on invoices, footer fallback, and policy contact pages
            </p>
          </div>

          <div className="space-y-1.5">
            <label className="text-sm font-medium text-neutral-700 flex items-center gap-1.5">
              <Phone className="w-4 h-4 text-neutral-400" />
              Secondary Phone
            </label>
            <Input
              value={formData.secondaryPhone || ""}
              onChange={(e) => handleInputChange("secondaryPhone", e.target.value)}
              placeholder="e.g. 9585051511"
            />
            <p className="text-xs text-neutral-400">
              Second contact number linked to Privacy Policy &amp; Terms pages
            </p>
          </div>
        </div>
      </Card>

      {/* 2. Address & Location */}
      <Card className="p-6 border border-neutral-200 shadow-sm rounded-xl bg-white space-y-6">
        <div className="flex items-center gap-3 pb-4 border-b border-neutral-100">
          <div className="p-2 rounded-lg bg-secondary-50 text-secondary-600">
            <MapPin className="w-5 h-5" />
          </div>
          <div>
            <h2 className="text-lg font-semibold text-neutral-900">Address & Location</h2>
            <p className="text-sm text-neutral-500">
              Registered business location displayed on storefront maps and invoice headers.
            </p>
          </div>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
          <div className="space-y-1.5 md:col-span-2">
            <label className="text-sm font-medium text-neutral-700">Street Address</label>
            <Textarea
              rows={2}
              value={formData.address || ""}
              onChange={(e) => handleInputChange("address", e.target.value)}
              placeholder="Enter the street address"
            />
          </div>

          <div className="space-y-1.5">
            <div className="flex items-center justify-between">
              <label className="text-sm font-medium text-neutral-700">PIN Code</label>
              {isPincodeLoading && <span className="text-xs text-primary font-medium">Checking directory...</span>}
            </div>
            <Input
              value={formData.pincode || ""}
              onChange={(e) => handlePincodeChange(e.target.value)}
              placeholder="Enter the PIN code"
              maxLength={6}
            />
            {pincodeLookupError && <p className="text-xs text-red-500 font-medium">{pincodeLookupError}</p>}
          </div>

          <div className="space-y-1.5">
            <div className="flex items-center justify-between">
              <label className="text-sm font-medium text-neutral-700">City</label>
              <span className="text-xs text-neutral-400">Auto-filled</span>
            </div>
            <Input
              value={formData.city || ""}
              readOnly
              tabIndex={-1}
              className="bg-neutral-100 text-neutral-600 cursor-not-allowed select-none shadow-none focus:outline-none"
              placeholder={isPincodeLoading ? "Fetching city..." : "Auto-filled from PIN Code"}
            />
          </div>

          <div className="space-y-1.5">
            <div className="flex items-center justify-between">
              <label className="text-sm font-medium text-neutral-700">State</label>
              <span className="text-xs text-neutral-400">Auto-filled</span>
            </div>
            <Input
              value={formData.state || ""}
              readOnly
              tabIndex={-1}
              className="bg-neutral-100 text-neutral-600 cursor-not-allowed select-none shadow-none focus:outline-none"
              placeholder={isPincodeLoading ? "Fetching state..." : "Auto-filled from PIN Code"}
            />
          </div>

          <div className="space-y-1.5">
            <label className="text-sm font-medium text-neutral-700">Country</label>
            <Input
              value={formData.country || "India"}
              readOnly
              tabIndex={-1}
              className="bg-neutral-100 text-neutral-600 cursor-not-allowed select-none shadow-none focus:outline-none"
              placeholder="India"
            />
          </div>
        </div>
      </Card>

      {/* 3. Tax & Legal Compliance */}
      <Card className="p-6 border border-neutral-200 shadow-sm rounded-xl bg-white space-y-6">
        <div className="flex items-center gap-3 pb-4 border-b border-neutral-100">
          <div className="p-2 rounded-lg bg-secondary-50 text-secondary-600">
            <FileText className="w-5 h-5" />
          </div>
          <div>
            <h2 className="text-lg font-semibold text-neutral-900">Tax & Compliance</h2>
            <p className="text-sm text-neutral-500">
              Tax identification numbers used for GST invoice generation.
            </p>
          </div>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
          <div className="space-y-1.5">
            <label className="text-sm font-medium text-neutral-700">GST Number</label>
            <Input
              value={formData.gstNumber || ""}
              onChange={(e) => handleInputChange("gstNumber", e.target.value.toUpperCase())}
              placeholder="Enter the GST number"
              maxLength={15}
            />
          </div>

          <div className="space-y-1.5">
            <label className="text-sm font-medium text-neutral-700">PAN Number</label>
            <Input
              value={formData.panNumber || ""}
              onChange={(e) => handleInputChange("panNumber", e.target.value.toUpperCase())}
              placeholder="Enter the PAN number"
              maxLength={10}
            />
          </div>

          <div className="flex items-center justify-between md:col-span-2 pt-2 border-t border-neutral-100">
            <div>
              <p className="text-sm font-medium text-neutral-800">Active Status</p>
              <p className="text-xs text-neutral-500">Enable or disable active company profile status.</p>
            </div>
            <Switch
              checked={formData.isActive ?? true}
              onCheckedChange={(checked) => handleInputChange("isActive", checked)}
            />
          </div>
        </div>
      </Card>

      {/* 4. Social Media Links */}
      <Card className="p-6 border border-neutral-200 shadow-sm rounded-xl bg-white space-y-6">
        <div className="flex items-center gap-3 pb-4 border-b border-neutral-100">
          <div className="p-2 rounded-lg bg-secondary-50 text-secondary-600">
            <Share2 className="w-5 h-5" />
          </div>
          <div>
            <h2 className="text-lg font-semibold text-neutral-900">Social Media Links</h2>
            <p className="text-sm text-neutral-500">
              Manage the social profile links displayed in the customer storefront footer.
            </p>
          </div>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
          <div className="space-y-1.5">
            <label className="text-sm font-medium text-neutral-700 flex items-center gap-2">
              <span className="w-2.5 h-2.5 rounded-full bg-[#E1306C]" />
              Instagram Profile URL
            </label>
            <Input
              value={socialLinks.instagram}
              onChange={(e) => handleSocialChange("instagram", e.target.value)}
              placeholder="Enter the Instagram profile URL"
            />
            <p className="text-xs text-neutral-400">Links with the Instagram icon in footer</p>
          </div>

          <div className="space-y-1.5">
            <label className="text-sm font-medium text-neutral-700 flex items-center gap-2">
              <span className="w-2.5 h-2.5 rounded-full bg-[#1877F2]" />
              Facebook Page URL
            </label>
            <Input
              value={socialLinks.facebook}
              onChange={(e) => handleSocialChange("facebook", e.target.value)}
              placeholder="Enter the Facebook page URL"
            />
            <p className="text-xs text-neutral-400">Links with the Facebook icon in footer</p>
          </div>

          <div className="space-y-1.5">
            <label className="text-sm font-medium text-neutral-700 flex items-center gap-2">
              <span className="w-2.5 h-2.5 rounded-full bg-[#FF0000]" />
              YouTube Channel URL
            </label>
            <Input
              value={socialLinks.youtube}
              onChange={(e) => handleSocialChange("youtube", e.target.value)}
              placeholder="Enter the YouTube channel URL"
            />
            <p className="text-xs text-neutral-400">Links with the YouTube icon in footer</p>
          </div>

          <div className="space-y-1.5">
            <label className="text-sm font-medium text-neutral-700 flex items-center gap-2">
              <span className="w-2.5 h-2.5 rounded-full bg-black" />
              Twitter / X Profile URL
            </label>
            <Input
              value={socialLinks.twitter}
              onChange={(e) => handleSocialChange("twitter", e.target.value)}
              placeholder="Enter the Twitter / X profile URL"
            />
            <p className="text-xs text-neutral-400">Optional profile link for X (Twitter)</p>
          </div>

          <div className="space-y-1.5">
            <label className="text-sm font-medium text-neutral-700 flex items-center gap-2">
              <span className="w-2.5 h-2.5 rounded-full bg-[#25D366]" />
              WhatsApp Support Number
            </label>
            <Input
              type="tel"
              inputMode="numeric"
              maxLength={14}
              value={socialLinks.whatsapp}
              onChange={(e) => handleSocialChange("whatsapp", e.target.value)}
              placeholder="e.g. 8838972425"
            />
            <p className="text-xs text-neutral-400">
              Primary support number for Customer Service WhatsApp Support &amp; footer popup
            </p>
          </div>

          <div className="space-y-1.5">
            <label className="text-sm font-medium text-neutral-700 flex items-center gap-2">
              <span className="w-2.5 h-2.5 rounded-full bg-[#25D366]" />
              WhatsApp Secondary Number
            </label>
            <Input
              type="tel"
              inputMode="numeric"
              maxLength={14}
              value={socialLinks.whatsappSecondary}
              onChange={(e) => handleSocialChange("whatsappSecondary", e.target.value)}
              placeholder="e.g. 9585051511"
            />
            <p className="text-xs text-neutral-400">
              Optional second WhatsApp number shown in the footer social icon popup
            </p>
          </div>
        </div>
      </Card>

      {/* Submit Button */}
      <div className="flex justify-end gap-3 pt-2">
        <Button
          type="submit"
          disabled={isSaving}
          className="min-w-[140px] gap-2 cursor-pointer bg-secondary-600 hover:bg-secondary-700 text-white"
        >
          {isSaving ? (
            <>
              <Loader2 className="w-4 h-4 animate-spin" />
              Saving...
            </>
          ) : (
            <>
              <Save className="w-4 h-4" />
              Save Settings
            </>
          )}
        </Button>
      </div>
    </form>
  );
}

export default CompanySettingsForm;
