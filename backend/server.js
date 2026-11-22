require('dotenv').config();
const express = require('express');
const cors = require('cors');
const axios = require('axios');
const fs = require('fs');
const path = require('path');

const app = express();
app.use(cors());
app.use(express.json());

const DB_FILE = path.join(__dirname, 'database.json');

const FIXED_SLOTS = [
  '09:00 AM - 12:00 PM',
  '12:00 PM - 03:00 PM',
  '03:00 PM - 06:00 PM',
  '06:00 PM - 09:00 PM',
  '09:00 PM - 12:00 AM',
];

const INITIAL_DATA = {
  movie: {
    theaterName: 'Janta Cinema',
    city: 'Reengus, Jaipur, Rajasthan',
    title: 'Pushpa 2: The Rule',
    tagline: 'Experience Cinema in Grandeur on Our Giant Single Screen',
    posterUrl: 'https://images.unsplash.com/photo-1536440136628-849c177e76a1?auto=format&fit=crop&w=800&q=80',
    bannerUrl: 'https://images.unsplash.com/photo-1489599849927-2ee91cede3ba?auto=format&fit=crop&w=1600&q=80',
    genre: 'Action • Drama • Thriller',
    duration: '3h 15m',
    language: 'Hindi (Dolby Atmos)',
    certificate: 'UA',
    storyline:
      'Pushpa Raj rises against powerful syndicates and ruthless adversaries to protect his empire and honor. Witness larger-than-life action, gripping drama, and thunderous sound on our flagship single screen.',
    cast: [
      { name: 'Allu Arjun', role: 'Pushpa Raj', photo: 'https://images.unsplash.com/photo-1506794778202-cad84cf45f1d?auto=format&fit=crop&w=200&q=80' },
      { name: 'Rashmika Mandanna', role: 'Srivalli', photo: 'https://images.unsplash.com/photo-1534528741775-53994a69daeb?auto=format&fit=crop&w=200&q=80' },
      { name: 'Fahadh Faasil', role: 'SP Bhanwar Singh', photo: 'https://images.unsplash.com/photo-1507003211169-0a1dd7228f2d?auto=format&fit=crop&w=200&q=80' },
    ],
    pricing: { recliner: 350, gold: 220, silver: 150 },
  },
  bookings: [],
};

function readDB() {
  if (!fs.existsSync(DB_FILE)) {
    fs.writeFileSync(DB_FILE, JSON.stringify(INITIAL_DATA, null, 2));
  }
  return JSON.parse(fs.readFileSync(DB_FILE, 'utf-8'));
}

function writeDB(data) {
  fs.writeFileSync(DB_FILE, JSON.stringify(data, null, 2));
}

// Initialize DB file on startup
readDB();
console.log('✅ Local Theater Database Ready (database.json)');

const CF_BASE_URL =
  process.env.CASHFREE_ENV === 'PRODUCTION'
    ? 'https://api.cashfree.com/pg'
    : 'https://sandbox.cashfree.com/pg';

// 1. Get Current Movie & 5 Fixed Slots
app.get('/api/movie', (req, res) => {
  const db = readDB();
  res.json({ movie: db.movie, slots: FIXED_SLOTS });
});

// 2. Get Booked Seats for Date + Slot
app.get('/api/seats', (req, res) => {
  const { date, slot } = req.query;
  const db = readDB();
  const bookedSeats = db.bookings
    .filter((b) => b.date === date && b.slot === slot && b.status === 'CONFIRMED')
    .flatMap((b) => b.seats);
  res.json({ bookedSeats });
});

// 3. Create Cashfree Sandbox/Production Order
app.post('/api/payment/create-order', async (req, res) => {
  try {
    const { amount, date, slot, seats, customerName, customerPhone } = req.body;
    const db = readDB();

    const taken = db.bookings
      .filter((b) => b.date === date && b.slot === slot && b.status === 'CONFIRMED')
      .flatMap((b) => b.seats);

    if (seats.some((s) => taken.includes(s))) {
      return res.status(400).json({ error: 'Kuch seats abhi book ho gayi hain! Doosri seats chunein.' });
    }

    const orderId = 'CF_ORD_' + Date.now();

    if (!process.env.CASHFREE_APP_ID || process.env.CASHFREE_APP_ID.includes('YourCashfreeSandboxAppId')) {
      return res.json({
        simulatedSandbox: true,
        orderId,
        paymentSessionId: 'sandbox_session_' + Date.now(),
        env: 'sandbox',
      });
    }

    const response = await axios.post(
      `${CF_BASE_URL}/orders`,
      {
        order_id: orderId,
        order_amount: amount,
        order_currency: 'INR',
        customer_details: {
          customer_id: 'CUST_' + customerPhone,
          customer_name: customerName,
          customer_email: 'guest@theater.in',
          customer_phone: customerPhone,
        },
      },
      {
        headers: {
          'x-client-id': process.env.CASHFREE_APP_ID,
          'x-client-secret': process.env.CASHFREE_SECRET_KEY,
          'x-api-version': '2023-08-01',
          'Content-Type': 'application/json',
        },
      }
    );

    res.json({
      simulatedSandbox: false,
      orderId: response.data.order_id,
      paymentSessionId: response.data.payment_session_id,
      env: process.env.CASHFREE_ENV === 'PRODUCTION' ? 'production' : 'sandbox',
    });
  } catch (err) {
    res.status(500).json({ error: err.response?.data?.message || err.message });
  }
});

// 4. Verify Cashfree Payment & Save Ticket
app.post('/api/payment/verify', async (req, res) => {
  try {
    const { simulatedSandbox, orderId, bookingData } = req.body;
    let cfPaymentId = 'CF_SANDBOX_PAY_' + Date.now();

    if (!simulatedSandbox) {
      const response = await axios.get(`${CF_BASE_URL}/orders/${orderId}`, {
        headers: {
          'x-client-id': process.env.CASHFREE_APP_ID,
          'x-client-secret': process.env.CASHFREE_SECRET_KEY,
          'x-api-version': '2023-08-01',
        },
      });

      if (response.data.order_status !== 'PAID') {
        return res.status(400).json({ error: 'Payment abhi complete nahi hua hai!' });
      }
      cfPaymentId = String(response.data.cf_order_id || orderId);
    }

    const db = readDB();
    const bookingId = 'TKT-' + Math.floor(100000 + Math.random() * 900000);
    const newBooking = {
      bookingId,
      ...bookingData,
      cfOrderId: orderId,
      cfPaymentId,
      status: 'CONFIRMED',
      createdAt: new Date().toISOString(),
    };

    db.bookings.unshift(newBooking);
    writeDB(db);

    res.json({ success: true, booking: newBooking });
  } catch (err) {
    res.status(500).json({ error: err.response?.data?.message || err.message });
  }
});

// 5. Admin Update Movie
app.put('/api/admin/movie', (req, res) => {
  const db = readDB();
  db.movie = { ...db.movie, ...req.body };
  writeDB(db);
  res.json({ success: true, movie: db.movie });
});

// 6. Admin Get All Bookings
app.get('/api/admin/bookings', (req, res) => {
  const db = readDB();
  res.json({ bookings: db.bookings });
});



app.get('/api/ticket/:bookingId', function(req, res) {
  const db = readDB();
  const id = req.params.bookingId.trim().toUpperCase();
  const ticket = db.bookings.find(function(b) { return b.bookingId.toUpperCase() === id; });
  if (!ticket) return res.status(404).json({ error: 'Ticket not found: ' + id });
  res.json({ ticket: ticket, movie: db.movie });
});

app.patch('/api/ticket/:bookingId/checkin', function(req, res) {
  const db = readDB();
  const id = req.params.bookingId.trim().toUpperCase();
  const idx = db.bookings.findIndex(function(b) { return b.bookingId.toUpperCase() === id; });
  if (idx === -1) return res.status(404).json({ error: 'Ticket not found' });
  db.bookings[idx].checkedIn = true;
  db.bookings[idx].checkedInAt = new Date().toLocaleTimeString('en-IN');
  writeDB(db);
  res.json({ success: true, ticket: db.bookings[idx] });
});

const PORT = process.env.PORT || 5000;
app.listen(PORT, function() { console.log('Backend running on http://localhost:' + PORT); });
