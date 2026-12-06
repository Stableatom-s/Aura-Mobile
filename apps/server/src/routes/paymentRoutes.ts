import { Router, Request, Response } from 'express';
import crypto from 'crypto';
import Razorpay from 'razorpay';
import { User } from '../models/User.js';
import { CreditTransaction } from '../models/CreditTransaction.js';
import { requireAuth, AuthRequest } from '../middleware/auth.js';

const router = Router();

export const CREDIT_PACKS: Record<
  string,
  { id: string; name: string; credits: number; amountInPaise: number; displayPrice: string }
> = {
  starter_50: {
    id: 'starter_50',
    name: 'Starter Pack',
    credits: 50,
    amountInPaise: 9900, // ₹99
    displayPrice: '₹99',
  },
  plus_150: {
    id: 'plus_150',
    name: 'Plus Pack',
    credits: 150,
    amountInPaise: 24900, // ₹249
    displayPrice: '₹249',
  },
  pro_350: {
    id: 'pro_350',
    name: 'Pro Pack',
    credits: 350,
    amountInPaise: 49900, // ₹499
    displayPrice: '₹499',
  },
};

function getRazorpayClient() {
  const key_id = process.env.RAZORPAY_KEY_ID;
  const key_secret = process.env.RAZORPAY_KEY_SECRET;
  if (!key_id || !key_secret) {
    throw new Error('RAZORPAY_KEY_ID and RAZORPAY_KEY_SECRET must be configured in .env');
  }
  return { client: new Razorpay({ key_id, key_secret }), keyId: key_id, keySecret: key_secret };
}

async function fulfillTransactionOnce(razorpayOrderId: string, razorpayPaymentId?: string) {
  const lockedTx = await CreditTransaction.findOneAndUpdate(
    { razorpayOrderId, status: { $ne: 'paid' } },
    {
      $set: {
        status: 'paid',
        ...(razorpayPaymentId ? { razorpayPaymentId } : {}),
      },
    },
    { new: true }
  );

  if (!lockedTx) {
    // Already fulfilled earlier—fetch current user balance safely
    const existingTx = await CreditTransaction.findOne({ razorpayOrderId });
    const existingUser = existingTx ? await User.findById(existingTx.userId) : null;
    return { alreadyProcessed: true, credits: existingUser?.credits ?? 0 };
  }

  const updatedUser = await User.findByIdAndUpdate(
    lockedTx.userId,
    {
      $inc: { credits: lockedTx.credits },
      $set: { 'subscription.isPro': true, 'subscription.plan': 'Credits' },
    },
    { new: true }
  );

  return {
    alreadyProcessed: false,
    credits: updatedUser?.credits ?? lockedTx.credits,
    addedCredits: lockedTx.credits,
  };
}

// GET /api/payments/packs — Fetch available credit packs & current balance
router.get('/packs', requireAuth, async (req: AuthRequest, res: Response): Promise<void> => {
  try {
    const user = await User.findById(req.userId).select('credits');
    res.json({
      success: true,
      credits: user?.credits ?? 0,
      packs: Object.values(CREDIT_PACKS),
    });
  } catch (error: any) {
    res.status(500).json({ success: false, message: error.message });
  }
});

// POST /api/payments/create-order — Create Razorpay Order for selected credit pack
router.post('/create-order', requireAuth, async (req: AuthRequest, res: Response): Promise<void> => {
  try {
    const { packId } = req.body;
    const pack = CREDIT_PACKS[packId];

    if (!pack) {
      res.status(400).json({ success: false, message: 'Invalid credit pack selected' });
      return;
    }

    const { client, keyId } = getRazorpayClient();

    const order = await client.orders.create({
      amount: pack.amountInPaise,
      currency: 'INR',
      receipt: `aura_${req.userId}_${Date.now()}`.slice(0, 40),
      notes: {
        userId: String(req.userId),
        packId: pack.id,
        credits: String(pack.credits),
      },
    });

    await CreditTransaction.create({
      userId: req.userId,
      packId: pack.id,
      credits: pack.credits,
      amountInPaise: pack.amountInPaise,
      currency: 'INR',
      razorpayOrderId: order.id,
      status: 'created',
    });

    res.json({
      success: true,
      keyId,
      orderId: order.id,
      amount: pack.amountInPaise,
      currency: 'INR',
      pack,
    });
  } catch (error: any) {
    console.error('Create Razorpay Order Error:', error);
    res.status(500).json({ success: false, message: error.message || 'Failed to create payment order' });
  }
});

// POST /api/payments/verify — Verify Razorpay signature and grant credits atomically
router.post('/verify', requireAuth, async (req: AuthRequest, res: Response): Promise<void> => {
  try {
    const { razorpay_order_id, razorpay_payment_id, razorpay_signature } = req.body;

    if (!razorpay_order_id || !razorpay_payment_id || !razorpay_signature) {
      res.status(400).json({ success: false, message: 'Missing Razorpay payment verification fields' });
      return;
    }

    const { keySecret } = getRazorpayClient();
    const expectedSignature = crypto
      .createHmac('sha256', keySecret)
      .update(`${razorpay_order_id}|${razorpay_payment_id}`)
      .digest('hex');

    if (expectedSignature !== razorpay_signature) {
      res.status(400).json({ success: false, message: 'Invalid payment signature' });
      return;
    }

    const result = await fulfillTransactionOnce(razorpay_order_id, razorpay_payment_id);

    res.json({
      success: true,
      credits: result.credits,
      addedCredits: result.addedCredits ?? 0,
    });
  } catch (error: any) {
    console.error('Payment Verification Error:', error);
    res.status(500).json({ success: false, message: error.message || 'Payment verification failed' });
  }
});

// POST /api/payments/webhook — Background Razorpay webhook (payment.captured)
router.post('/webhook', async (req: Request, res: Response): Promise<void> => {
  try {
    const webhookSecret = process.env.RAZORPAY_WEBHOOK_SECRET;
    const signature = req.headers['x-razorpay-signature'] as string | undefined;

    if (webhookSecret && signature) {
      const rawBody = Buffer.isBuffer(req.body) ? req.body : JSON.stringify(req.body);
      const expected = crypto.createHmac('sha256', webhookSecret).update(rawBody).digest('hex');
      if (expected !== signature) {
        res.status(400).json({ success: false, message: 'Invalid webhook signature' });
        return;
      }
    }

    const event = Buffer.isBuffer(req.body) ? JSON.parse(req.body.toString('utf8')) : req.body;

    if (event?.event === 'payment.captured') {
      const payment = event.payload?.payment?.entity;
      if (payment?.order_id) {
        await fulfillTransactionOnce(payment.order_id, payment.id);
      }
    }

    res.json({ status: 'ok' });
  } catch (error: any) {
    console.error('Razorpay Webhook Error:', error);
    res.status(500).json({ success: false, message: error.message });
  }
});

export default router;