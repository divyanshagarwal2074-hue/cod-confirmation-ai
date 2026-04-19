const express = require("express");
const axios = require("axios");
const app = express();
app.use(express.json());

// ============================================
// CONFIGURATION - Apni keys yahan daalo
// ============================================
const CONFIG = {
  TWILIO_ACCOUNT_SID: process.env.TWILIO_ACCOUNT_SID,
  TWILIO_AUTH_TOKEN: process.env.TWILIO_AUTH_TOKEN,
  TWILIO_WHATSAPP_FROM: "whatsapp:+14155238886", // Twilio sandbox number
  SELLER_WHATSAPP: process.env.SELLER_WHATSAPP,  // Seller ka WhatsApp e.g. whatsapp:+919876543210
  PORT: process.env.PORT || 3000,
};

// ============================================
// VAPI WEBHOOK - Call khatam hone par aata hai
// ============================================
app.post("/vapi-webhook", async (req, res) => {
  console.log("📞 VAPI Webhook received!");
  console.log(JSON.stringify(req.body, null, 2));

  try {
    const message = req.body.message;

    // Sirf end-of-call-report handle karo
    if (!message || message.type !== "end-of-call-report") {
      return res.sendStatus(200);
    }

    const call = message;
    const transcript = call.transcript || "";
    const customerPhone = call.customer?.number || "Unknown";

    console.log("📋 Call ended. Transcript:", transcript);
    console.log("📱 Customer phone:", customerPhone);

    // Transcript se order details nikalo
    const orderDetails = extractOrderDetails(transcript);

    console.log("📦 Order Details:", orderDetails);

    // WhatsApp notification bhejo seller ko
    await sendWhatsAppNotification(customerPhone, orderDetails, transcript);

    res.sendStatus(200);
  } catch (error) {
    console.error("❌ Webhook error:", error.message);
    res.sendStatus(200); // Always 200 to VAPI
  }
});

// ============================================
// ORDER DETAILS NIKALO TRANSCRIPT SE
// ============================================
function extractOrderDetails(transcript) {
  const lowerTranscript = transcript.toLowerCase();

  // Check karo customer ne confirm kiya ya cancel
  let status = "Unknown";
  if (
    lowerTranscript.includes("confirm") ||
    lowerTranscript.includes("yes") ||
    lowerTranscript.includes("haan") ||
    lowerTranscript.includes("han") ||
    lowerTranscript.includes("bilkul") ||
    lowerTranscript.includes("pressed 1") ||
    lowerTranscript.includes("1")
  ) {
    status = "✅ CONFIRMED";
  } else if (
    lowerTranscript.includes("cancel") ||
    lowerTranscript.includes("no") ||
    lowerTranscript.includes("nahi") ||
    lowerTranscript.includes("nhi") ||
    lowerTranscript.includes("pressed 2") ||
    lowerTranscript.includes("2")
  ) {
    status = "❌ CANCELLED";
  }

  return {
    status,
    timestamp: new Date().toLocaleString("en-IN", { timeZone: "Asia/Kolkata" }),
  };
}

// ============================================
// WHATSAPP NOTIFICATION BHEJO
// ============================================
async function sendWhatsAppNotification(customerPhone, orderDetails, transcript) {
  const message = `
🛍️ *COD ORDER UPDATE*
━━━━━━━━━━━━━━━━━━━
📱 Customer: ${customerPhone}
📦 Status: ${orderDetails.status}
🕐 Time: ${orderDetails.timestamp}
━━━━━━━━━━━━━━━━━━━
📝 *Call Summary:*
${transcript.slice(0, 500)}
━━━━━━━━━━━━━━━━━━━
_Powered by COD Confirm AI_ 🤖
  `.trim();

  try {
    const twilioUrl = `https://api.twilio.com/2010-04-01/Accounts/${CONFIG.TWILIO_ACCOUNT_SID}/Messages.json`;

    const response = await axios.post(
      twilioUrl,
      new URLSearchParams({
        From: CONFIG.TWILIO_WHATSAPP_FROM,
        To: CONFIG.SELLER_WHATSAPP,
        Body: message,
      }),
      {
        auth: {
          username: CONFIG.TWILIO_ACCOUNT_SID,
          password: CONFIG.TWILIO_AUTH_TOKEN,
        },
        headers: {
          "Content-Type": "application/x-www-form-urlencoded",
        },
      }
    );

    console.log("✅ WhatsApp sent! SID:", response.data.sid);
  } catch (error) {
    console.error("❌ WhatsApp error:", error.response?.data || error.message);
  }
}

// ============================================
// HEALTH CHECK
// ============================================
app.get("/", (req, res) => {
  res.json({
    status: "✅ COD Confirm AI is running!",
    endpoints: {
      vapi_webhook: "/vapi-webhook",
    },
  });
});

// ============================================
// SERVER START
// ============================================
app.listen(CONFIG.PORT, () => {
  console.log(`
🚀 COD Confirm AI Started!
🌐 Running on port ${CONFIG.PORT}
📞 Waiting for VAPI webhooks...
  `);
});

module.exports = app;
