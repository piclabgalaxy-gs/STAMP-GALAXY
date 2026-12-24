// Cleans text typed into the customer form so that no special characters
// (. , - / ( ) & etc.) can enter the data. Gujarati/other scripts are removed too,
// because the e-stamping portal accepts only English letters and digits.
//
// Change this to false if you do NOT want names/addresses forced to CAPITAL letters.
export const UPPERCASE_NAMES = true;

const TEXT_FIELDS = [
  "purchased_by", "description_of_document",
  "first_party_name", "first_party_address1", "first_party_address2", "first_party_address3",
  "second_party_name", "second_party_address1", "second_party_address2", "second_party_address3",
];

export function sanitizeField(field, value) {
  let v = String(value ?? "");
  if (TEXT_FIELDS.includes(field)) {
    // every run of unwanted characters becomes ONE space ("K.R." -> "K R", "1-2/3" -> "1 2 3")
    v = v.replace(/[^A-Za-z0-9 ]+/g, " ").replace(/ {2,}/g, " ").replace(/^ /, "");
    return UPPERCASE_NAMES ? v.toUpperCase() : v;
  }
  if (field.endsWith("_pin")) return v.replace(/\D/g, "").slice(0, 6);
  if (field.endsWith("_mobile")) return v.replace(/\D/g, "").slice(0, 10);
  if (field.endsWith("_pan")) return v.replace(/[^A-Za-z0-9]/g, "").toUpperCase().slice(0, 10);
  if (field === "stamp_duty_amount") return v.replace(/\D/g, "");
  if (field === "consideration_price") return v.replace(/[^0-9.]/g, "");
  if (field.endsWith("_email")) return v.replace(/[^A-Za-z0-9@._+-]/g, "");
  return v;
}

// Cleans every text field of the whole form (used once more at submit time).
export function sanitizeAll(data) {
  const out = { ...data };
  Object.keys(out).forEach((k) => {
    if (typeof out[k] === "string") out[k] = sanitizeField(k, out[k]).trim();
  });
  return out;
}
