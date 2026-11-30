const mongoose = require('mongoose');
const axios = require('axios');

const FIXED_SLOTS = [
  '09:00 AM - 12:00 PM',
  '12:00 PM - 03:00 PM',
  '03:00 PM - 06:00 PM',
  '06:00 PM - 09:00 PM',
  '09:00 PM - 12:00 AM',
];

const movieSchema = new mongoose.Schema({
  theaterName: { type: String, default: "S. Kumar's Janta Cinema" },
  established: { type: String, default: 'Since 1981' },
  city: { type: String, default: 'Reengus, Jaipur, Rajasthan' },
  title: { type: String, default: 'Ramayana' },
  tagline: { type: String, default: 'Experience the Epic Saga on the Biggest Single Screen in Reengus' },
  posterUrl: { type: String, default: 'https://images.unsplash.com/photo-1604514628550-37477afdf4e3?auto=format&fit=crop&w=800&q=85' },
  genre: { type: String, default: 'Epic • Mythological • Drama' },
  duration: { type: String, default: '3h 10m' },
  language: { type: String, default: 'Hindi (Dolby Digital)' },
  certificate: { type: String, default: 'U' },
  storyline: { type: String, default: "Witness the timeless epic of Lord Rama, Sita, and Lakshmana brought to life on the grand single screen of S. Kumar's Janta Cinema, Reengus." },
  cast: {
    type: Array,
    default: [
      { name: 'Ranbir Kapoor', role: 'Lord Rama', photo: 'https://images.unsplash.com/photo-1506794778202-cad84cf45f1d?auto=format&fit=crop&w=200&q=80' },
      { name: 'Sai Pallavi', role: 'Goddess Sita', photo: 'https://images.unsplash.com/photo-1534528741775-53994a69daeb?auto=format&fit=crop&w=200&q=80' },
      { name: 'Yash', role: 'Ravana', photo: 'https://images.unsplash.com/photo-1507003211169-0a1dd7228f2d?auto=format&fit=crop&w=200&q=80' },
    ],
  },
  pricing: {
    prime: { type: Number, default: 250 },
    normal: { type: Number, default: 250 },
    bookingOpen: { type: Boolean, default: false },
  },
}, { timestamps: true });

const bookingSchema = new mongoose.Schema({
  bookingId: { type: String, unique: true, required: true },
  movieTitle: String,
  theaterName: String,
  date: String,
  slot: String,
  seats: [String],
  totalAmount: Number,
  customerName: String,
  customerPhone: String,
  cfOrderId: String,
  cfPaymentId: String,
  status: { type: String, default: 'CONFIRMED' },
  checkedIn: { type: Boolean, default: false },
  checkedInAt: { type: String, default: '' },
}, { timestamps: true });

const Movie = mongoose.models.Movie || mongoose.model('Movie', movieSchema);
const Booking = mongoose.models.Booking || mongoose.model('Booking', bookingSchema);

let isConnected = false;
async function connectDB() {
  if (isConnected) return;
  await mongoose.connect(process.env.MONGO_URI);
  isConnected = true;
  const count = await Movie.countDocuments();
  if (count === 0) {
    await Movie.create({});
  }
}

const CF_BASE_URL =
  process.env.CASHFREE_ENV === 'PRODUCTION'
    ? 'https://api.cashfree.com/pg'
    : 'https://sandbox.cashfree.com/pg';

module.exports = async (req, res) => {
  res.setHeader('Access-Control-Allow-Origin', '*');
  res.setHeader('Access-Control-Allow-Methods', 'GET,POST,PUT,PATCH,OPTIONS');
  res.setHeader('Access-Control-Allow-Headers', 'Content-Type');
  if (req.method === 'OPTIONS') return res.status(200).end();

  try {
    await connectDB();
    const url = req.url.split('?')[0];

    // 1. GET /api/movie
    if (req.method === 'GET' && url === '/api/movie') {
      const movie = await Movie.findOne().sort({ updatedAt: -1 });
      return res.json({ movie, slots: FIXED_SLOTS });
    }

    // 2. GET /api/seats
    if (req.method === 'GET' && url === '/api/seats') {
      const { date, slot } = req.query;
      const bookings = await Booking.find({ date, slot, status: 'CONFIRMED' });
      return res.json({ bookedSeats: bookings.flatMap((b) => b.seats) });
    }

    // 3. POST /api/payment/create-order
    if (req.method === 'POST' && url === '/api/payment/create-order') {
      const { amount, date, slot, seats, customerName, customerPhone } = req.body;
      const existing = await Booking.find({ date, slot, status: 'CONFIRMED' });
      const taken = existing.flatMap((b) => b.seats);
      if (seats.some((s) => taken.includes(s))) {
        return res.status(400).json({ error: 'Selected seats are already booked!' });
      }

      const orderId = 'CF_ORD_' + Date.now();
      if (!process.env.CASHFREE_APP_ID || process.env.CASHFREE_APP_ID.includes('YourCashfree')) {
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
            customer_email: 'guest@jantacinema.in',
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

      return res.json({
        simulatedSandbox: false,
        orderId: response.data.order_id,
        paymentSessionId: response.data.payment_session_id,
        env: process.env.CASHFREE_ENV === 'PRODUCTION' ? 'production' : 'sandbox',
      });
    }

    // 4. POST /api/payment/verify
    if (req.method === 'POST' && url === '/api/payment/verify') {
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
          return res.status(400).json({ error: 'Payment not completed!' });
        }
        cfPaymentId = String(response.data.cf_order_id || orderId);
      }

      const bookingId = 'TKT-' + Math.floor(100000 + Math.random() * 900000);
      const booking = await Booking.create({
        bookingId,
        ...bookingData,
        cfOrderId: orderId,
        cfPaymentId,
        status: 'CONFIRMED',
      });
      return res.json({ success: true, booking });
    }

    // 5. PUT /api/admin/movie
    if (req.method === 'PUT' && url === '/api/admin/movie') {
      const movie = await Movie.findOne().sort({ updatedAt: -1 });
      Object.assign(movie, req.body);
      await movie.save();
      return res.json({ success: true, movie });
    }

    // 6. GET /api/admin/bookings
    if (req.method === 'GET' && url === '/api/admin/bookings') {
      const bookings = await Booking.find().sort({ createdAt: -1 });
      return res.json({ bookings });
    }

    // 7. GET /api/ticket/:bookingId
    if (req.method === 'GET' && url.startsWith('/api/ticket/')) {
      const id = url.split('/api/ticket/')[1].replace(/\//g, '').trim().toUpperCase();
      const ticket = await Booking.findOne({ bookingId: id });
      if (!ticket) return res.status(404).json({ error: 'Ticket not found: ' + id });
      return res.json({ ticket });
    }

    // 8. PATCH /api/ticket/:bookingId/checkin
    if (req.method === 'PATCH' && url.endsWith('/checkin')) {
      const id = url.split('/api/ticket/')[1].replace('/checkin', '').trim().toUpperCase();
      const ticket = await Booking.findOneAndUpdate(
        { bookingId: id },
        { checkedIn: true, checkedInAt: new Date().toLocaleTimeString('en-IN') },
        { new: true }
      );
      if (!ticket) return res.status(404).json({ error: 'Ticket not found' });
      return res.json({ success: true, ticket });
    }

    // 9. GET /api/mcp/tools (Microsoft Copilot Studio / MCP Tool Discovery)
    if (req.method === 'GET' && url === '/api/mcp/tools') {
      return res.json({
        server: '67technologies-cinema-mcp',
        version: '1.0.0',
        tools: [
          {
            name: 'getShowInfo',
            description: 'Get currently screening movie, 5 fixed daily show timings, ticket rate, and bookingOpen status.',
            inputSchema: { type: 'object', properties: {} },
          },
          {
            name: 'getSeatAvailability',
            description: 'Check booked and available seat count out of 500 seats for a given date (YYYY-MM-DD) and slot.',
            inputSchema: {
              type: 'object',
              properties: {
                date: { type: 'string', description: 'Show date in YYYY-MM-DD format' },
                slot: { type: 'string', description: 'Exact show slot string' },
              },
              required: ['date', 'slot'],
            },
          },
          {
            name: 'checkBookingStatus',
            description: 'Verify a confirmed ticket using bookingId (e.g., TKT-123456).',
            inputSchema: {
              type: 'object',
              properties: { bookingId: { type: 'string' } },
              required: ['bookingId'],
            },
          },
        ],
      });
    }

    // 10. POST /api/mcp/execute (Scoped MCP Tool Execution)
    if (req.method === 'POST' && url === '/api/mcp/execute') {
      const { tool, arguments: args = {} } = req.body || {};

      if (tool === 'getShowInfo') {
        const movie = await Movie.findOne().sort({ updatedAt: -1 });
        return res.json({
          ok: true,
          data: {
            theaterName: movie.theaterName,
            city: movie.city,
            title: movie.title,
            duration: movie.duration,
            language: movie.language,
            certificate: movie.certificate,
            ticketRate: movie.pricing?.prime ?? 250,
            bookingOpen: Boolean(movie.pricing?.bookingOpen),
            slots: FIXED_SLOTS,
          },
        });
      }

      if (tool === 'getSeatAvailability') {
        const targetDate = args.date || new Date().toISOString().split('T')[0];
        const targetSlot = args.slot || FIXED_SLOTS[2];
        const bookings = await Booking.find({ date: targetDate, slot: targetSlot, status: 'CONFIRMED' });
        const bookedCount = bookings.reduce((sum, b) => sum + (b.seats?.length || 0), 0);
        return res.json({
          ok: true,
          data: {
            date: targetDate,
            slot: targetSlot,
            totalSeats: 500,
            bookedSeats: bookedCount,
            availableSeats: Math.max(0, 500 - bookedCount),
          },
        });
      }

      if (tool === 'checkBookingStatus') {
        const id = String(args.bookingId || '').trim().toUpperCase();
        const ticket = await Booking.findOne({ bookingId: id });
        if (!ticket) return res.status(404).json({ ok: false, error: 'Ticket not found: ' + id });
        return res.json({
          ok: true,
          data: {
            bookingId: ticket.bookingId,
            movieTitle: ticket.movieTitle,
            date: ticket.date,
            slot: ticket.slot,
            seats: ticket.seats,
            status: ticket.status,
            checkedIn: ticket.checkedIn,
          },
        });
      }

      return res.status(400).json({ ok: false, error: 'Unknown MCP tool: ' + tool });
    }

    // 11. POST /api/agent/chat (Bilingual Deterministic + Live DB Cinema Copilot)
    if (req.method === 'POST' && url === '/api/agent/chat') {
      const { message = '', date, slot } = req.body || {};
      const q = String(message).trim();
      const lower = q.toLowerCase();
      const movie = await Movie.findOne().sort({ updatedAt: -1 });
      const rate = movie?.pricing?.prime ?? 250;
      const isOpen = Boolean(movie?.pricing?.bookingOpen);

      // A. Ticket ID lookup (e.g. TKT-123456)
      const tktMatch = q.match(/TKT-\d+/i);
      if (tktMatch) {
        const id = tktMatch[0].toUpperCase();
        const ticket = await Booking.findOne({ bookingId: id });
        if (!ticket) {
          return res.json({
            mode: 'MCP_DB_LOOKUP',
            reply: `Ticket ${id} नहीं मिला। कृपया सही Ticket ID (जैसे TKT-123456) जांचें। / Ticket ${id} was not found.`,
          });
        }
        return res.json({
          mode: 'MCP_DB_LOOKUP',
          reply: `✅ Ticket ${ticket.bookingId} Confirmed!\n• Movie: ${ticket.movieTitle}\n• Date & Show: ${ticket.date} (${ticket.slot})\n• Seats: ${ticket.seats.join(', ')}\n• Gate Check-In: ${ticket.checkedIn ? 'Checked In' : 'Pending'}`,
        });
      }

      // B. Deterministic Policy Rules (Refund / Cancellation / Address / Food)
      if (lower.includes('refund') || lower.includes('cancel') || lower.includes('रद्द') || lower.includes('रिफंड')) {
        return res.json({
          mode: 'DETERMINISTIC_POLICY',
          reply: `📋 Policy Rule: कन्फर्म हो चुके टिकट पर ऑनलाइन कैंसलेशन या रिफंड उपलब्ध नहीं है। किसी तकनीकी सहायता के लिए शो से 30 मिनट पहले बॉक्स ऑफिस काउंटर पर संपर्क करें।`,
        });
      }

      if (lower.includes('location') || lower.includes('address') || lower.includes('kaha') || lower.includes('कहाँ') || lower.includes('पता')) {
        return res.json({
          mode: 'DETERMINISTIC_POLICY',
          reply: `📍 ${movie.theaterName} (Since 1981) — ${movie.city}। 500-सीट का विशाल सिंगल-स्क्रीन ऑडिटोरियम।`,
        });
      }

      // C. Live Seat Availability via DB
      if (lower.includes('seat') || lower.includes('khali') || lower.includes('available') || lower.includes('सीट') || lower.includes('खाली')) {
        const targetDate = date || new Date().toISOString().split('T')[0];
        const targetSlot = slot || FIXED_SLOTS[2];
        const bookings = await Booking.find({ date: targetDate, slot: targetSlot, status: 'CONFIRMED' });
        const bookedCount = bookings.reduce((sum, b) => sum + (b.seats?.length || 0), 0);
        const avail = Math.max(0, 500 - bookedCount);
        return res.json({
          mode: 'MCP_DB_LOOKUP',
          reply: `🎟️ Live Seat Status (${targetDate} • ${targetSlot}):\n• Available Seats: ${avail} / 500\n• Booked: ${bookedCount}\n• Ticket Rate: ₹${rate} Flat\n• Booking Status: ${isOpen ? 'OPEN (आप अभी सीट चुनकर बुक कर सकते हैं)' : 'SHOWCASE ONLY (नया शो शेड्यूल होने पर बुकिंग खुलेगी)'}`,
        });
      }

      // D. Default Show & Timing Overview
      return res.json({
        mode: 'MCP_DB_LOOKUP',
        reply: `🎬 ${movie.theaterName} में अभी "${movie.title}" (${movie.language}, ${movie.duration}) प्रदर्शित हो रही है।\n• Ticket Price: ₹${rate} Flat (Prime Box & Lower Stall)\n• 5 Daily Shows: ${FIXED_SLOTS.join(' | ')}\n• Booking Status: ${isOpen ? 'OPEN' : 'Showcase Only'}\n\nआप मुझसे सीट उपलब्धता, रिफंड पॉलिसी, या अपना Ticket ID (TKT-XXXXXX) पूछ सकते हैं!`,
      });
    }

    return res.status(404).json({ error: 'API route not found' });
  } catch (err) {
    return res.status(500).json({ error: err.message });
  }
};