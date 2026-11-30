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

// 7. MCP Tool Discovery & Execution + Cinema Agent Chat
app.get('/api/mcp/tools', (req, res) => {
  res.json({
    server: '67technologies-cinema-mcp',
    version: '1.0.0',
    tools: [
      { name: 'getShowInfo', description: 'Get current movie, 5 fixed slots, pricing, and booking status.' },
      { name: 'getSeatAvailability', description: 'Get available seats out of 500 for date and slot.' },
      { name: 'checkBookingStatus', description: 'Verify ticket status by bookingId (TKT-XXXXXX).' },
    ],
  });
});

app.post('/api/mcp/execute', (req, res) => {
  const { tool, arguments: args = {} } = req.body || {};
  const db = readDB();
  const rate = db.movie?.pricing?.prime ?? db.movie?.pricing?.recliner ?? 250;

  if (tool === 'getShowInfo') {
    return res.json({
      ok: true,
      data: {
        theaterName: db.movie.theaterName,
        city: db.movie.city,
        title: db.movie.title,
        ticketRate: rate,
        bookingOpen: Boolean(db.movie.bookingOpen),
        slots: FIXED_SLOTS,
      },
    });
  }

  if (tool === 'getSeatAvailability') {
    const targetDate = args.date || new Date().toISOString().split('T')[0];
    const targetSlot = args.slot || FIXED_SLOTS[2];
    const bookedCount = db.bookings
      .filter((b) => b.date === targetDate && b.slot === targetSlot && b.status === 'CONFIRMED')
      .reduce((sum, b) => sum + (b.seats?.length || 0), 0);
    return res.json({
      ok: true,
      data: { date: targetDate, slot: targetSlot, totalSeats: 500, bookedSeats: bookedCount, availableSeats: 500 - bookedCount },
    });
  }

  if (tool === 'checkBookingStatus') {
    const id = String(args.bookingId || '').trim().toUpperCase();
    const ticket = db.bookings.find((b) => b.bookingId.toUpperCase() === id);
    if (!ticket) return res.status(404).json({ ok: false, error: 'Ticket not found: ' + id });
    return res.json({ ok: true, data: ticket });
  }

  return res.status(400).json({ ok: false, error: 'Unknown MCP tool: ' + tool });
});

app.post('/api/agent/chat', (req, res) => {
  const { message = '', date, slot } = req.body || {};
  const q = String(message).trim();
  const lower = q.toLowerCase();
  const db = readDB();
  const rate = db.movie?.pricing?.prime ?? db.movie?.pricing?.recliner ?? 250;
  const isOpen = Boolean(db.movie?.bookingOpen);

  const tktMatch = q.match(/TKT-\d+/i);
  if (tktMatch) {
    const id = tktMatch[0].toUpperCase();
    const ticket = db.bookings.find((b) => b.bookingId.toUpperCase() === id);
    if (!ticket) {
      return res.json({ mode: 'MCP_DB_LOOKUP', reply: `Ticket ${id} नहीं मिला। कृपया सही Ticket ID जांचें।` });
    }
    return res.json({
      mode: 'MCP_DB_LOOKUP',
      reply: `✅ Ticket ${ticket.bookingId} Confirmed!\n• Movie: ${ticket.movieTitle}\n• Date & Show: ${ticket.date} (${ticket.slot})\n• Seats: ${ticket.seats.join(', ')}`,
    });
  }

  if (lower.includes('refund') || lower.includes('cancel') || lower.includes('रद्द') || lower.includes('रिफंड')) {
    return res.json({
      mode: 'DETERMINISTIC_POLICY',
      reply: `📋 Policy Rule: कन्फर्म हो चुके टिकट पर ऑनलाइन कैंसलेशन या रिफंड उपलब्ध नहीं है।`,
    });
  }

  if (lower.includes('seat') || lower.includes('khali') || lower.includes('available') || lower.includes('सीट') || lower.includes('खाली')) {
    const targetDate = date || new Date().toISOString().split('T')[0];
    const targetSlot = slot || FIXED_SLOTS[2];
    const bookedCount = db.bookings
      .filter((b) => b.date === targetDate && b.slot === targetSlot && b.status === 'CONFIRMED')
      .reduce((sum, b) => sum + (b.seats?.length || 0), 0);
    return res.json({
      mode: 'MCP_DB_LOOKUP',
      reply: `🎟️ Live Seat Status (${targetDate} • ${targetSlot}):\n• Available Seats: ${500 - bookedCount} / 500\n• Ticket Rate: ₹${rate} Flat\n• Booking: ${isOpen ? 'OPEN' : 'Showcase Only'}`,
    });
  }

  return res.json({
    mode: 'MCP_DB_LOOKUP',
    reply: `🎬 ${db.movie.theaterName} में "${db.movie.title}" के 5 डेली शो हैं: ${FIXED_SLOTS.join(' | ')} (₹${rate} Flat)। आप सीट उपलब्धता, पॉलिसी या Ticket ID पूछ सकते हैं!`,
  });
});

const PORT = process.env.PORT || 5000;
app.listen(PORT, function() { console.log('Backend running on http://localhost:' + PORT); });
