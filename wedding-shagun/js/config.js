/**
 * Wedding Shagun Configuration
 * ----------------------------
 * Update the values below with your real wedding and UPI details.
 * Security tip: Keep your UPI ID hardcoded here—never read it from URL parameters.
 */
window.WEDDING_CONFIG = {
  coupleNames: "Kavya & Arjun",
  monogram: "K & A",
  weddingDate: "February 14, 2027",
  venue: "Jaipur, Rajasthan",
  welcomeMessage:
    "Your presence and blessings are our greatest gift. If you wish to send us Shagun, you can do so seamlessly below.",

  // Optional: URL or relative path (e.g., "./assets/couple.jpg"). Leave "" to show the monogram crest.
  couplePhotoUrl: "",

  // IMPORTANT: Replace with your verified UPI ID and account holder name before sharing!
  upiId: "arjun.kavya@demobank",
  payeeName: "Kavya & Arjun",
  currency: "INR",
  defaultNotePrefix: "Wedding Shagun",

  // Auspicious preset Shagun amounts in INR
  presetAmounts: [501, 1001, 2101, 5101, 11001],
  defaultAmount: 1001,

  // Google Sheet "Wedding Shagun Ledger" Web App URL — logs guest names, amounts, ref codes & blessings
  // Leave "" if you want a pure static site with no external submission.
  blessingEndpoint: "",

  // Banner maker on shader7.com: always a direct UPI QR to the visitor's own UPI ID
  bannerAllowWebsiteMode: false,
  bannerDefaultMode: "direct",
  bannerPageTitle: "Shagun Banner Maker — Free UPI QR Wedding Banner | Shader7",

  // Poster / venue standee text
  posterHeading: "Send Your Blessings & Shagun",
  posterSubheading: "Scan to bless the newlyweds via any UPI app"
};
