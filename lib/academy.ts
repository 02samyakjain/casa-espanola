// Shown on receipts and certificates. Set in env; defaults are placeholders you should replace.
export const academy = {
  name: process.env.ACADEMY_NAME ?? "Casa Española",
  tagline: "Spanish Language Academy",
  address: process.env.ACADEMY_ADDRESS ?? "Update ACADEMY_ADDRESS in environment",
  phone: process.env.ACADEMY_PHONE ?? "",
  email: process.env.ACADEMY_EMAIL ?? "",
};
