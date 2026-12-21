/** Pure message builders for external channels (unit-tested; no I/O). */

export type OutgoingNotification = {
  type: string;
  title: string;
  body: string | null;
  link: string | null;
  recipientName: string;
  organizationName: string;
};

const escapeHtml = (s: string) =>
  s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;").replace(/'/g, "&#39;");

export const absoluteLink = (siteUrl: string, link: string | null) =>
  link && link.startsWith("/") ? `${siteUrl.replace(/\/$/, "")}${link}` : `${siteUrl.replace(/\/$/, "")}/notifications`;

export function renderEmail(n: OutgoingNotification, siteUrl: string) {
  const url = absoluteLink(siteUrl, n.link);
  const subject = n.title.length > 140 ? `${n.title.slice(0, 137)}…` : n.title;
  const text = [`Hi ${n.recipientName},`, "", n.title, n.body ?? "", "", `Open: ${url}`, "", `— ${n.organizationName} CRM`]
    .filter((line, i, all) => !(line === "" && all[i - 1] === ""))
    .join("\n");
  const html = `<!doctype html><html><body style="margin:0;background:#f6f7f9;font-family:-apple-system,Segoe UI,Roboto,sans-serif;color:#1f2328">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0"><tr><td align="center" style="padding:24px">
<table role="presentation" width="560" cellpadding="0" cellspacing="0" style="max-width:560px;background:#fff;border:1px solid #e5e7eb;border-radius:8px">
<tr><td style="padding:24px">
<p style="margin:0 0 4px;font-size:12px;color:#6b7280">${escapeHtml(n.organizationName)} · Agency CRM</p>
<h1 style="margin:0 0 12px;font-size:18px;line-height:1.4">${escapeHtml(n.title)}</h1>
${n.body ? `<p style="margin:0 0 16px;font-size:14px;line-height:1.5;white-space:pre-wrap;color:#374151">${escapeHtml(n.body)}</p>` : ""}
<a href="${escapeHtml(url)}" style="display:inline-block;background:#2b3a8f;color:#fff;text-decoration:none;padding:10px 16px;border-radius:6px;font-size:14px">Open in CRM</a>
</td></tr></table>
<p style="font-size:12px;color:#9ca3af;margin:16px 0 0">You can change which emails you get in Settings → Notifications.</p>
</td></tr></table></body></html>`;
  return { subject, text, html };
}

/** WhatsApp template parameters: {{1}} = title, {{2}} = link. Limits per Cloud API. */
export function whatsappTemplateParams(n: OutgoingNotification, siteUrl: string) {
  const clean = (s: string, max: number) => s.replace(/[\n\t]+/g, " ").replace(/ {5,}/g, "    ").slice(0, max);
  return [clean(n.title, 900), absoluteLink(siteUrl, n.link)];
}

/** "+91 98000 00001" -> "919800000001" (Cloud API wants digits only). */
export const toWhatsAppNumber = (e164: string) => e164.replace(/[^\d]/g, "");
