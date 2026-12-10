export const categories = {
  booking: "Booking help",
  tutor_matching: "Tutor matching",
  class_issue: "Class issue",
  payment: "Payment issue",
  progress: "Progress or report question",
  other: "Other",
};
export const channels = { call: "Call", whatsapp: "WhatsApp", email: "Email" };

export function normalisePhone(phone: string) {
  return phone.trim().replace(/[ ()-]/g, "");
}

export function validPhone(phone: string) {
  return /^[+]?[0-9]{10,15}$/.test(phone);
}
