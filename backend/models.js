const mongoose = require('mongoose');

const movieSchema = new mongoose.Schema({
  theaterName: { type: String, default: 'Rajwada Luxe Cinema' },
  city: { type: String, default: 'Jaipur, Rajasthan' },
  title: { type: String, required: true },
  tagline: { type: String, default: 'Experience Cinema in Grandeur on Our Giant Single Screen' },
  posterUrl: { type: String, required: true },
  bannerUrl: { type: String, required: true },
  genre: { type: String, default: 'Action • Drama • Thriller' },
  duration: { type: String, default: '3h 15m' },
  language: { type: String, default: 'Hindi (Dolby Atmos)' },
  certificate: { type: String, default: 'UA' },
  storyline: { type: String, required: true },
  cast: [
    {
      name: String,
      role: String,
      photo: String,
    },
  ],
  pricing: {
    recliner: { type: Number, default: 350 },
    gold: { type: Number, default: 220 },
    silver: { type: Number, default: 150 },
  },
}, { timestamps: true });

const bookingSchema = new mongoose.Schema({
  bookingId: { type: String, unique: true, required: true },
  movieTitle: { type: String, required: true },
  theaterName: { type: String, required: true },
  date: { type: String, required: true },
  slot: { type: String, required: true },
  seats: { type: [String], required: true },
  totalAmount: { type: Number, required: true },
  customerName: { type: String, required: true },
  customerPhone: { type: String, required: true },
  cfOrderId: { type: String, default: '' },
  cfPaymentId: { type: String, default: '' },
  status: { type: String, default: 'CONFIRMED' },
}, { timestamps: true });

module.exports = {
  Movie: mongoose.model('Movie', movieSchema),
  Booking: mongoose.model('Booking', bookingSchema),
};