import Stripe from "stripe";
import { env } from "../../config/env.js";
import { collection } from "../../config/db.js";
import { HttpError } from "../../utils/httpError.js";

const funds = () => collection("funds");
const CURRENCY = "usd";
const MIN_AMOUNT = 1;
const MAX_AMOUNT = 10000;

let stripe;
const getStripe = () => {
  if (!env.stripeKey) throw new HttpError(500, "Payment is not configured");
  stripe ??= new Stripe(env.stripeKey);
  return stripe;
};

// Marks our own payments, in case the same Stripe account is used by other sites
const APP = "bloodbridge";

// Saves a paid Checkout session once, whether the donor's browser or Stripe's webhook gets here first.
const recordSession = async (session, name) => {
  const doc = {
    name,
    email: session.metadata.email,
    amount: session.amount_total / 100,
    currency: session.currency,
    paymentIntentId: session.payment_intent,
    sessionId: session.id,
    createdAt: new Date(),
  };
  try {
    await funds().updateOne({ sessionId: session.id }, { $setOnInsert: doc }, { upsert: true });
  } catch (err) {
    if (err.code !== 11000) throw err; // both arrived at the same moment, and the other one saved it
  }
};

const parseAmount = (body) => {
  const amount = Number(body?.amount);
  if (!Number.isFinite(amount) || amount < MIN_AMOUNT || amount > MAX_AMOUNT) {
    throw new HttpError(400, `Amount must be between ${MIN_AMOUNT} and ${MAX_AMOUNT}`);
  }
  return amount;
};

// POST /funding/checkout { amount } - returns the URL of Stripe's hosted payment page
export const createCheckout = async (req, res, next) => {
  try {
    const amount = parseAmount(req.body);
    // send the donor back to the site they came from, but only if it is one of ours
    const origin = env.clientUrls.includes(req.headers.origin) ? req.headers.origin : env.clientUrls[0];
    const session = await getStripe().checkout.sessions.create({
      mode: "payment",
      customer_email: req.user.email,
      line_items: [
        {
          quantity: 1,
          price_data: {
            currency: CURRENCY,
            unit_amount: Math.round(amount * 100),
            product_data: { name: "Donation to BloodBridge" },
          },
        },
      ],
      metadata: { email: req.user.email, app: APP },
      success_url: `${origin}/dashboard/funding?session_id={CHECKOUT_SESSION_ID}`,
      cancel_url: `${origin}/dashboard/funding?canceled=1`,
    });
    res.json({ url: session.url });
  } catch (err) {
    next(err);
  }
};

// POST /funding/confirm { sessionId } - called when the donor returns from Stripe.
// Asks Stripe instead of trusting the browser. Safe to call twice: a session is recorded once.
export const confirmCheckout = async (req, res, next) => {
  try {
    const { sessionId } = req.body ?? {};
    if (typeof sessionId !== "string" || !sessionId.startsWith("cs_")) {
      throw new HttpError(400, "sessionId is required");
    }

    const session = await getStripe().checkout.sessions.retrieve(sessionId);
    if (session.metadata?.email !== req.user.email) throw new HttpError(403, "Forbidden");
    if (session.payment_status !== "paid") throw new HttpError(402, "This payment is not complete");

    await recordSession(session, req.user.name);
    // read it back, so confirming again returns the original date
    const saved = await funds().findOne({ sessionId: session.id }, { projection: { _id: 0, sessionId: 0 } });
    res.json(saved);
  } catch (err) {
    next(err);
  }
};

// POST /funding/webhook - Stripe calls this after a payment, even if the donor closed the browser.
// Any answer other than 2xx makes Stripe send the event again later.
export const stripeWebhook = async (req, res, next) => {
  try {
    if (!env.stripeWebhookSecret) throw new HttpError(500, "Webhook is not configured");

    let event;
    try {
      event = getStripe().webhooks.constructEvent(
        req.body,
        req.headers["stripe-signature"],
        env.stripeWebhookSecret
      );
    } catch (err) {
      if (err instanceof HttpError) throw err;
      throw new HttpError(400, "Invalid webhook signature");
    }

    const session = event.data.object;
    const isPayment = ["checkout.session.completed", "checkout.session.async_payment_succeeded"].includes(event.type);
    if (isPayment && session.payment_status === "paid" && session.metadata?.app === APP) {
      const user = await collection("user").findOne({ email: session.metadata.email });
      await recordSession(session, user?.name ?? "Donor");
    }
    res.json({ received: true });
  } catch (err) {
    next(err);
  }
};

// POST /funding/create-payment-intent { amount } - amount in dollars
export const createPaymentIntent = async (req, res, next) => {
  try {
    const amount = parseAmount(req.body);

    const intent = await getStripe().paymentIntents.create({
      amount: Math.round(amount * 100), // Stripe uses the smallest currency unit
      currency: CURRENCY,
      automatic_payment_methods: { enabled: true },
      metadata: { email: req.user.email },
    });
    res.json({ clientSecret: intent.client_secret });
  } catch (err) {
    next(err);
  }
};

// POST /funding { paymentIntentId } - call after Stripe confirms the payment.
// The amount is read from Stripe, never from the client.
export const saveFund = async (req, res, next) => {
  try {
    const { paymentIntentId } = req.body;
    if (typeof paymentIntentId !== "string" || !paymentIntentId) {
      throw new HttpError(400, "paymentIntentId is required");
    }

    const intent = await getStripe().paymentIntents.retrieve(paymentIntentId);
    if (intent.status !== "succeeded") throw new HttpError(400, "Payment has not succeeded");
    if (intent.metadata?.email !== req.user.email) throw new HttpError(403, "Forbidden");

    const doc = {
      name: req.user.name,
      email: req.user.email,
      amount: intent.amount / 100,
      currency: intent.currency,
      paymentIntentId: intent.id,
      sessionId: intent.id, // no Checkout session here, but sessionId has a unique index
      createdAt: new Date(),
    };
    try {
      const { insertedId } = await funds().insertOne(doc);
      res.status(201).json({ _id: insertedId, ...doc });
    } catch (err) {
      if (err.code === 11000) throw new HttpError(409, "This payment is already recorded");
      throw err;
    }
  } catch (err) {
    next(err);
  }
};

// GET /funding?page=&limit= - all funds, newest first
export const getFunds = async (req, res, next) => {
  try {
    const page = Math.max(parseInt(req.query.page) || 1, 1);
    const limit = Math.min(Math.max(parseInt(req.query.limit) || 10, 1), 100);

    const [data, total, sum] = await Promise.all([
      funds()
        .find({}, { projection: { name: 1, amount: 1, currency: 1, createdAt: 1 } })
        .sort({ createdAt: -1 })
        .skip((page - 1) * limit)
        .limit(limit)
        .toArray(),
      funds().countDocuments(),
      funds()
        .aggregate([{ $group: { _id: null, total: { $sum: "$amount" } } }])
        .toArray(),
    ]);
    res.json({
      data,
      total,
      totalAmount: sum[0]?.total || 0,
      page,
      limit,
      totalPages: Math.ceil(total / limit),
    });
  } catch (err) {
    next(err);
  }
};
