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

// POST /funding/create-payment-intent { amount } - amount in dollars
export const createPaymentIntent = async (req, res, next) => {
  try {
    const amount = Number(req.body.amount);
    if (!Number.isFinite(amount) || amount < MIN_AMOUNT || amount > MAX_AMOUNT) {
      throw new HttpError(400, `Amount must be between ${MIN_AMOUNT} and ${MAX_AMOUNT}`);
    }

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
        .find({}, { projection: { paymentIntentId: 0 } })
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
