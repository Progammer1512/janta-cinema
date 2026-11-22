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

    return res.status(404).json({ error: 'API route not found' });
  } catch (err) {
    return res.status(500).json({ error: err.message });
  }
};