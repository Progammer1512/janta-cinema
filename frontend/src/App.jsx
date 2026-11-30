import React, { useState, useEffect } from 'react';
import axios from 'axios';
import { load } from '@cashfreepayments/cashfree-js';
import { QRCodeSVG } from 'qrcode.react';
import {
  Film, Clock, Calendar, Users, Ticket, Sparkles, X,
  CheckCircle2, ArrowRight, MapPin, Phone, User,
  ShieldCheck, Award, CreditCard, Star, Scissors
} from 'lucide-react';
import AdminPortal from './AdminPortal';
import TicketVerify from './TicketVerify';
import CinemaCopilotWidget from './CinemaCopilotWidget';

const API = '/api';

const DEFAULT_SLOTS = [
  '09:00 AM - 12:00 PM',
  '12:00 PM - 03:00 PM',
  '03:00 PM - 06:00 PM',
  '06:00 PM - 09:00 PM',
  '09:00 PM - 12:00 AM',
];

const FALLBACK_MOVIE = {
  theaterName: "S. Kumar's Janta Cinema",
  established: 'Since 1981',
  city: 'Reengus, Jaipur, Rajasthan',
  title: 'Ramayana',
  tagline: 'Experience the Epic Saga on the Biggest Single Screen in Reengus',
  posterUrl: '/movie-poster.jpg',
  genre: 'Epic • Mythological • Drama',
  duration: '3h 10m',
  language: 'Hindi (Dolby Digital)',
  certificate: 'U',
  storyline:
    "Witness the timeless epic of Lord Rama, Sita, and Lakshmana brought to life on the grand single screen of S. Kumar's Janta Cinema, Reengus.",
  cast: [
    { name: 'Ranbir Kapoor', role: 'Lord Rama', photo: 'https://images.unsplash.com/photo-1506794778202-cad84cf45f1d?auto=format&fit=crop&w=200&q=80' },
    { name: 'Sai Pallavi', role: 'Goddess Sita', photo: 'https://images.unsplash.com/photo-1534528741775-53994a69daeb?auto=format&fit=crop&w=200&q=80' },
    { name: 'Yash', role: 'Ravana', photo: 'https://images.unsplash.com/photo-1507003211169-0a1dd7228f2d?auto=format&fit=crop&w=200&q=80' },
  ],
  pricing: { prime: 250, normal: 250 },
};

// 500 Seats: 126 Prime (6 x 21) + 374 Normal (17 x 22)
const PRIME_ROWS = Array.from({ length: 6 }, (_, i) => ({ row: `P${i + 1}`, cols: 21 }));
const NORMAL_ROWS = Array.from({ length: 17 }, (_, i) => ({ row: `N${i + 1}`, cols: 22 }));

export default function App() {
  const isAdminRoute = window.location.pathname.toLowerCase().startsWith('/admin');

  const [movie, setMovie] = useState(FALLBACK_MOVIE);
  const [slots, setSlots] = useState(DEFAULT_SLOTS);
  const [bookedSeats, setBookedSeats] = useState([]);

  const [selectedDate, setSelectedDate] = useState(() => new Date().toISOString().split('T')[0]);
  const [selectedSlot, setSelectedSlot] = useState(DEFAULT_SLOTS[2]);
  const [selectedSeats, setSelectedSeats] = useState([]);
  const [customer, setCustomer] = useState({ name: '', phone: '' });
  const [loadingPay, setLoadingPay] = useState(false);
  const [sandboxModal, setSandboxModal] = useState(null);
  const [confirmedTicket, setConfirmedTicket] = useState(null);
  const [bookingClosedNotice, setBookingClosedNotice] = useState(false);

  const fetchMovieData = async () => {
    try {
      const res = await axios.get(`${API}/movie`);
      if (res.data?.movie) setMovie(res.data.movie);
      if (res.data?.slots) setSlots(res.data.slots);
    } catch {
      // Uses fallback seamlessly
    }
  };

  const fetchSeats = async (d, s) => {
    try {
      const res = await axios.get(`${API}/seats`, { params: { date: d, slot: s } });
      setBookedSeats(res.data.bookedSeats || []);
    } catch {
      setBookedSeats([]);
    }
  };

  useEffect(() => {
    fetchMovieData();
  }, []);

  useEffect(() => {
    if (!isAdminRoute && selectedDate && selectedSlot) {
      fetchSeats(selectedDate, selectedSlot);
    }
  }, [selectedDate, selectedSlot, isAdminRoute]);

 if (window.location.pathname.toLowerCase().startsWith('/ticket/')) {
    const rawId = window.location.pathname.split('/')[2] || '';
    return <TicketVerify bookingId={rawId.trim()} />;
  
}

  if (isAdminRoute) {
    return <AdminPortal movie={movie} setMovie={setMovie} />;
  }

  const upcomingDates = Array.from({ length: 5 }, (_, i) => {
    const d = new Date();
    d.setDate(d.getDate() + i);
    return {
      iso: d.toISOString().split('T')[0],
      day: i === 0 ? 'Today' : i === 1 ? 'Tomorrow' : d.toLocaleDateString('en-IN', { weekday: 'short' }),
      dateNum: d.toLocaleDateString('en-IN', { day: '2-digit', month: 'short' }),
    };
  });

  const ticketRate = movie.pricing?.prime ?? 250;

  const toggleSeat = (seatId) => {
    if (bookedSeats.includes(seatId)) return;
    setSelectedSeats((prev) =>
      prev.includes(seatId) ? prev.filter((s) => s !== seatId) : [...prev, seatId]
    );
  };

  const totalAmount = selectedSeats.length * ticketRate;

  const handleProceedToPay = async (e) => {
    e.preventDefault();
    if (selectedSeats.length === 0) return alert('Kripya kam se kam 1 seat chunein!');
    if (!customer.name.trim() || customer.phone.trim().length < 10) {
      return alert('Kripya apna Naam aur 10-digit Mobile Number bharein!');
    }

    const bookingData = {
      movieTitle: movie.title,
      theaterName: movie.theaterName,
      date: selectedDate,
      slot: selectedSlot,
      seats: [...selectedSeats].sort(),
      totalAmount,
      customerName: customer.name.trim(),
      customerPhone: customer.phone.trim(),
    };

   try {
    if (!movie.bookingOpen) {
      setBookingClosedNotice(true);
      return;
    }
    setLoadingPay(true);
      const orderRes = await axios.post(`${API}/payment/create-order`, {
        amount: totalAmount,
        date: selectedDate,
        slot: selectedSlot,
        seats: selectedSeats,
        customerName: customer.name.trim(),
        customerPhone: customer.phone.trim(),
      });

      if (orderRes.data.simulatedSandbox) {
        setSandboxModal({ orderId: orderRes.data.orderId, amount: totalAmount, bookingData });
        setLoadingPay(false);
        return;
      }

      const cashfree = await load({ mode: orderRes.data.env });
      await cashfree.checkout({
        paymentSessionId: orderRes.data.paymentSessionId,
        redirectTarget: '_modal',
      });

      const verifyRes = await axios.post(`${API}/payment/verify`, {
        simulatedSandbox: false,
        orderId: orderRes.data.orderId,
        bookingData,
      });

      if (verifyRes.data.success) {
        setConfirmedTicket(verifyRes.data.booking);
        setSelectedSeats([]);
        setCustomer({ name: '', phone: '' });
        fetchSeats(selectedDate, selectedSlot);
      }
    } catch {
      setSandboxModal({ orderId: 'CF_ORD_' + Date.now(), amount: totalAmount, bookingData });
    } finally {
      setLoadingPay(false);
    }
  };

  const completeSimulatedSandbox = async () => {
    try {
      setLoadingPay(true);
      const verifyRes = await axios.post(`${API}/payment/verify`, {
        simulatedSandbox: true,
        orderId: sandboxModal.orderId,
        bookingData: sandboxModal.bookingData,
      });

      if (verifyRes.data.success) {
        setSandboxModal(null);
        setConfirmedTicket(verifyRes.data.booking);
        setSelectedSeats([]);
        setCustomer({ name: '', phone: '' });
        fetchSeats(selectedDate, selectedSlot);
      }
    } catch {
      const localTicket = {
        bookingId: 'TKT-' + Math.floor(100000 + Math.random() * 900000),
        ...sandboxModal.bookingData,
      };
      setSandboxModal(null);
      setConfirmedTicket(localTicket);
      setBookedSeats((prev) => [...prev, ...localTicket.seats]);
      setSelectedSeats([]);
      setCustomer({ name: '', phone: '' });
    } finally {
      setLoadingPay(false);
    }
  };

  return (
    <div className="min-h-screen bg-[#111216] text-zinc-100 font-sans selection:bg-amber-500 selection:text-zinc-950">
      {/* Neumorphic Top Bar */}
      <header className="sticky top-0 z-40 bg-[#111216]/90 backdrop-blur-xl border-b border-white/[0.06]">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 py-4 flex items-center justify-between">
          <div className="flex items-center gap-3.5">
            <div className="w-12 h-12 rounded-2xl neu-btn flex items-center justify-center text-amber-400">
              <Film className="w-6 h-6 stroke-[2.2]" />
            </div>
            <div>
              <div className="flex items-center gap-2.5">
                <h1 className="text-lg sm:text-xl font-black tracking-tight text-white">
                  {movie.theaterName}
                </h1>
                <span className="hidden sm:inline-flex items-center gap-1 text-[10px] font-extrabold uppercase tracking-widest px-2.5 py-0.5 rounded-full neu-pressed text-amber-400">
                  Since 1981
                </span>
              </div>
              <p className="text-xs text-zinc-400 flex items-center gap-1 mt-0.5">
                <MapPin className="w-3.5 h-3.5 text-amber-400" /> {movie.city} • 500-Seat Single Screen
              </p>
            </div>
          </div>

          <a
            href="#book-now"
            onClick={(e) => {
              if (!movie.bookingOpen) {
                e.preventDefault();
                setBookingClosedNotice(true);
              }
            }}
            className="px-5 py-2.5 rounded-xl bg-gradient-to-r from-amber-400 to-amber-500 hover:from-amber-300 hover:to-amber-400 text-zinc-950 font-extrabold text-sm shadow-lg transition cursor-pointer"
          >
            Book Tickets • ₹{ticketRate}
          </a>
        </div>
      </header>

      {/* Hero Spotlight Section */}
      <section className="max-w-7xl mx-auto px-4 sm:px-6 pt-8 pb-10">
        <div className="neu-card rounded-[2rem] p-6 sm:p-9 grid lg:grid-cols-12 gap-8 items-center">
          {/* Movie Poster */}
          <div className="lg:col-span-3 flex justify-center">
            <div className="p-2.5 rounded-3xl neu-pressed w-56 sm:w-64 lg:w-full">
              <div className="relative rounded-2xl overflow-hidden shadow-2xl">
                <img src={movie.posterUrl} alt={movie.title} className="w-full aspect-[2/3] object-cover" />
                <div className="absolute inset-0 bg-gradient-to-t from-black/85 via-transparent to-transparent" />
                <div className="absolute top-3 left-3 bg-amber-500 text-zinc-950 text-[10px] font-black px-2.5 py-1 rounded-md uppercase tracking-widest shadow">
                  Now Screening
                </div>
                <div className="absolute bottom-3 left-3 right-3 flex items-center justify-between text-xs">
                  <span className="flex items-center gap-1 text-amber-400 font-bold">
                    <Star className="w-3.5 h-3.5 fill-amber-400" /> Blockbuster
                  </span>
                  <span className="bg-black/75 px-2 py-0.5 rounded text-zinc-200 font-semibold">
                    {movie.certificate}
                  </span>
                </div>
              </div>
            </div>
          </div>

          {/* Movie Info & Cast */}
          <div className="lg:col-span-5 space-y-5">
            <div className="inline-flex items-center gap-2 px-3.5 py-1.5 rounded-full neu-pressed text-amber-400 text-xs font-semibold">
              <Sparkles className="w-3.5 h-3.5" /> Exclusive Single-Screen Presentation
            </div>

            <div>
              <h2 className="text-4xl sm:text-5xl font-black tracking-tight text-white">{movie.title}</h2>
              <p className="text-amber-400/90 text-sm sm:text-base mt-1.5 font-medium">{movie.tagline}</p>
            </div>

            <div className="flex flex-wrap items-center gap-2.5 text-xs text-zinc-300">
              <span className="px-3.5 py-1.5 rounded-xl neu-btn font-medium">{movie.genre}</span>
              <span className="px-3.5 py-1.5 rounded-xl neu-btn flex items-center gap-1.5">
                <Clock className="w-3.5 h-3.5 text-amber-400" /> {movie.duration}
              </span>
              <span className="px-3.5 py-1.5 rounded-xl neu-btn">{movie.language}</span>
            </div>

            <div className="neu-pressed p-4 rounded-2xl">
              <h3 className="text-[10px] uppercase tracking-widest text-zinc-400 font-bold mb-1">Synopsis</h3>
              <p className="text-zinc-300 text-sm leading-relaxed">{movie.storyline}</p>
            </div>

            <div>
              <h3 className="text-[10px] uppercase tracking-widest text-zinc-400 font-bold mb-2.5 flex items-center gap-1.5">
                <Users className="w-3.5 h-3.5 text-amber-400" /> Star Cast
              </h3>
              <div className="flex flex-wrap gap-3">
                {movie.cast?.map((actor, idx) => (
                  <div key={idx} className="flex items-center gap-2.5 neu-btn pr-4 pl-1.5 py-1.5 rounded-full">
                    <img src={actor.photo} alt={actor.name} className="w-8 h-8 rounded-full object-cover" />
                    <div>
                      <p className="text-xs font-semibold text-white">{actor.name}</p>
                      <p className="text-[10px] text-zinc-400">{actor.role}</p>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          </div>

          {/* Straightened Janta Cinema Building Card */}
          <div className="lg:col-span-4">
            <div className="neu-pressed rounded-3xl p-4 space-y-4">
              <div className="relative h-56 sm:h-60 rounded-2xl overflow-hidden border border-amber-500/20 shadow-inner">
                <img
                  src="/janta-cinema.jpg"
                  alt="S. Kumar's Janta Cinema Since 1981"
                  className="w-full h-full object-cover object-center -rotate-[1.2deg] scale-[1.06]"
                />
                <div className="absolute inset-0 bg-gradient-to-t from-black/85 via-transparent to-transparent" />
                <div className="absolute bottom-3 left-3 right-3">
                  <p className="text-xs font-extrabold text-white">S. Kumar's Janta Cinema</p>
                  <p className="text-[11px] text-amber-400 flex items-center gap-1">
                    <Award className="w-3 h-3" /> Entertaining Reengus Since 1981
                  </p>
                </div>
              </div>

              <div className="grid grid-cols-3 gap-2.5 text-center">
                <div className="neu-btn rounded-2xl py-2.5">
                  <p className="text-sm font-black text-white">500</p>
                  <p className="text-[10px] text-zinc-400">Total Seats</p>
                </div>
                <div className="neu-btn rounded-2xl py-2.5">
                  <p className="text-sm font-black text-amber-400">126</p>
                  <p className="text-[10px] text-zinc-400">Box Prime</p>
                </div>
                <div className="neu-btn rounded-2xl py-2.5">
                  <p className="text-sm font-black text-white">374</p>
                  <p className="text-[10px] text-zinc-400">Lower Stall</p>
                </div>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* Booking Section */}
      <section id="book-now" className="max-w-7xl mx-auto px-4 sm:px-6 pb-16 space-y-8">
        <div className="neu-card rounded-[2rem] p-6 sm:p-8 space-y-6">
          <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 border-b border-white/[0.06] pb-6">
            <div>
              <h3 className="text-lg font-bold text-white flex items-center gap-2">
                <Calendar className="w-5 h-5 text-amber-400" /> 1. Select Show Date
              </h3>
              <p className="text-xs text-zinc-400">Tap a date tile to view available seats</p>
            </div>

            <div className="flex flex-wrap gap-3">
              {upcomingDates.map((d) => {
                const active = selectedDate === d.iso;
                return (
                  <button
                    key={d.iso}
                    onClick={() => {
                      setSelectedDate(d.iso);
                      setSelectedSeats([]);
                    }}
                    className={`px-4 py-2.5 rounded-2xl text-left cursor-pointer transition ${
                      active ? 'neu-pressed text-amber-400 font-bold' : 'neu-btn text-zinc-300'
                    }`}
                  >
                    <div className="text-[11px] opacity-80">{d.day}</div>
                    <div className="text-sm">{d.dateNum}</div>
                  </button>
                );
              })}
            </div>
          </div>

          <div>
            <h3 className="text-lg font-bold text-white flex items-center gap-2 mb-4">
              <Clock className="w-5 h-5 text-amber-400" /> 2. Select Daily Show Timing (5 Fixed Shows)
            </h3>
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3.5">
              {slots.map((slot, idx) => {
                const active = selectedSlot === slot;
                return (
                  <button
                    key={slot}
                    onClick={() => {
                      setSelectedSlot(slot);
                      setSelectedSeats([]);
                    }}
                    className={`p-4 rounded-2xl text-left cursor-pointer transition ${
                      active ? 'neu-pressed text-white' : 'neu-btn text-zinc-400 hover:text-zinc-200'
                    }`}
                  >
                    <div className="flex items-center justify-between">
                      <span className="text-[10px] uppercase tracking-widest font-bold text-amber-400">
                        Show #{idx + 1}
                      </span>
                      <span className={`w-2 h-2 rounded-full ${active ? 'bg-amber-400 shadow-[0_0_8px_#fbbf24]' : 'bg-emerald-500/60'}`} />
                    </div>
                    <div className="text-sm font-bold mt-1.5">{slot}</div>
                    <div className="text-[11px] text-emerald-400 mt-1">₹{ticketRate} Flat</div>
                  </button>
                );
              })}
            </div>
          </div>
        </div>

        {/* 3D Auditorium Seat Map + Checkout */}
        <div className="grid lg:grid-cols-12 gap-8 items-start">
          <div className="lg:col-span-8 neu-card rounded-[2rem] p-5 sm:p-8">
            <div className="flex flex-wrap items-center justify-between gap-3 mb-6">
              <div>
                <h3 className="text-lg font-bold text-white">3. Choose Your Seats (500-Seat Hall)</h3>
                <p className="text-xs text-zinc-400">3D Reclined View • Box Prime (126) & Lower Stall (374)</p>
              </div>
              <div className="flex items-center gap-4 text-xs text-zinc-400">
                <span className="flex items-center gap-1.5">
                  <span className="w-3.5 h-3.5 seat-3d inline-block" /> Normal
                </span>
                <span className="flex items-center gap-1.5">
                  <span className="w-3.5 h-3.5 seat-3d seat-3d-prime inline-block" /> Prime Box
                </span>
                <span className="flex items-center gap-1.5">
                  <span className="w-3.5 h-3.5 seat-3d seat-3d-selected inline-block" /> Selected
                </span>
                <span className="flex items-center gap-1.5">
                  <span className="w-3.5 h-3.5 seat-3d seat-3d-booked inline-block" /> Booked
                </span>
              </div>
            </div>

            <div className="overflow-x-auto pb-4">
              <div className="min-w-[660px] space-y-6">
                {/* UPPER BOX / BALCONY — PRIME (126 SEATS) */}
                <div className="neu-pressed rounded-3xl p-4 sm:p-5">
                  <div className="text-center text-xs font-extrabold text-amber-400 uppercase tracking-widest mb-3.5">
                    ★ Upper Box / Balcony — Prime Seats (126 Seats) • ₹{ticketRate}
                  </div>
                  <div className="space-y-2">
                    {PRIME_ROWS.map((r) => (
                      <div key={r.row} className="flex items-center justify-center gap-1.5">
                        <span className="w-7 text-[10px] font-bold text-amber-400/80">{r.row}</span>
                        <div className="flex gap-1">
                          {Array.from({ length: r.cols }, (_, cIdx) => {
                            const seatId = `${r.row}-${cIdx + 1}`;
                            const isBooked = bookedSeats.includes(seatId);
                            const isSelected = selectedSeats.includes(seatId);
                            return (
                              <button
                                key={seatId}
                                disabled={isBooked}
                                onClick={() => toggleSeat(seatId)}
                                title={`${seatId} • Prime Box (₹${ticketRate})`}
                                className={`w-5 h-5 text-[9px] font-bold flex items-center justify-center seat-3d seat-3d-prime ${
                                  isBooked
                                    ? 'seat-3d-booked cursor-not-allowed'
                                    : isSelected
                                    ? 'seat-3d-selected cursor-pointer'
                                    : 'text-amber-200 cursor-pointer'
                                }`}
                              >
                                {cIdx + 1}
                              </button>
                            );
                          })}
                        </div>
                        <span className="w-7 text-[10px] font-bold text-amber-400/80 text-right">{r.row}</span>
                      </div>
                    ))}
                  </div>
                </div>

                {/* LOWER STALL — NORMAL (374 SEATS) */}
                <div className="neu-pressed rounded-3xl p-4 sm:p-5">
                  <div className="text-center text-xs font-bold text-zinc-300 uppercase tracking-widest mb-3.5">
                    Lower Stall — Normal Seats (374 Seats) • ₹{ticketRate}
                  </div>
                  <div className="space-y-2">
                    {NORMAL_ROWS.map((r) => (
                      <div key={r.row} className="flex items-center justify-center gap-1.5">
                        <span className="w-7 text-[10px] font-bold text-zinc-500">{r.row}</span>
                        <div className="flex gap-1">
                          {Array.from({ length: r.cols }, (_, cIdx) => {
                            const seatId = `${r.row}-${cIdx + 1}`;
                            const isBooked = bookedSeats.includes(seatId);
                            const isSelected = selectedSeats.includes(seatId);
                            return (
                              <button
                                key={seatId}
                                disabled={isBooked}
                                onClick={() => toggleSeat(seatId)}
                                title={`${seatId} • Normal Stall (₹${ticketRate})`}
                                className={`w-5 h-5 text-[9px] font-bold flex items-center justify-center seat-3d ${
                                  isBooked
                                    ? 'seat-3d-booked cursor-not-allowed'
                                    : isSelected
                                    ? 'seat-3d-selected cursor-pointer'
                                    : 'text-zinc-300 cursor-pointer'
                                }`}
                              >
                                {cIdx + 1}
                              </button>
                            );
                          })}
                        </div>
                        <span className="w-7 text-[10px] font-bold text-zinc-500 text-right">{r.row}</span>
                      </div>
                    ))}
                  </div>
                </div>

                {/* Glowing 70mm Cinema Screen */}
                <div className="pt-4 text-center">
                  <div className="w-4/5 mx-auto h-4 rounded-b-full bg-gradient-to-r from-zinc-700 via-amber-200 to-zinc-700 shadow-[0_-14px_35px_rgba(251,191,36,0.5)] border-b-2 border-white/40" />
                  <p className="text-[11px] tracking-[0.35em] uppercase text-zinc-400 mt-2.5 font-semibold">
                    All Eyes This Way • 70mm Giant Screen
                  </p>
                </div>
              </div>
            </div>
          </div>

          {/* Booking Checkout Card */}
          <div className="lg:col-span-4 neu-card rounded-[2rem] p-6 sm:p-7 sticky top-24 space-y-5">
            <h3 className="text-lg font-bold text-white flex items-center gap-2 border-b border-white/[0.06] pb-3.5">
              <Ticket className="w-5 h-5 text-amber-400" /> Ticket Summary
            </h3>

            <div className="neu-pressed rounded-2xl p-4 space-y-2.5 text-sm">
              <div className="flex justify-between">
                <span className="text-zinc-400">Cinema</span>
                <span className="font-semibold text-white">{movie.theaterName}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-zinc-400">Movie</span>
                <span className="font-bold text-amber-400">{movie.title}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-zinc-400">Date & Show</span>
                <span className="text-zinc-200 text-right text-xs">
                  {selectedDate} <br /> {selectedSlot}
                </span>
              </div>
              <div className="flex justify-between items-start">
                <span className="text-zinc-400">Seats ({selectedSeats.length})</span>
                <span className="font-bold text-white text-right max-w-[170px] text-xs">
                  {selectedSeats.length > 0 ? selectedSeats.sort().join(', ') : 'Select seats from map'}
                </span>
              </div>
            </div>

            <div className="flex justify-between items-center px-1">
              <div>
                <span className="text-zinc-400 text-xs block">Total Payable</span>
                <span className="text-[11px] text-zinc-500">{selectedSeats.length} × ₹{ticketRate}</span>
              </div>
              <span className="text-3xl font-black text-amber-400">₹{totalAmount}</span>
            </div>

            <form onSubmit={handleProceedToPay} className="space-y-3.5 pt-1">
              <div>
                <label className="text-xs text-zinc-400 block mb-1.5">Full Name *</label>
                <div className="relative">
                  <User className="w-4 h-4 text-zinc-500 absolute left-3.5 top-3.5" />
                  <input
                    type="text"
                    required
                    placeholder="Enter your full name"
                    value={customer.name}
                    onChange={(e) => setCustomer({ ...customer, name: e.target.value })}
                    className="w-full neu-pressed rounded-xl pl-10 pr-3 py-3 text-sm text-white focus:outline-none"
                  />
                </div>
              </div>

              <div>
                <label className="text-xs text-zinc-400 block mb-1.5">Mobile Number *</label>
                <div className="relative">
                  <Phone className="w-4 h-4 text-zinc-500 absolute left-3.5 top-3.5" />
                  <input
                    type="tel"
                    required
                    placeholder="10-digit mobile number"
                    value={customer.phone}
                    onChange={(e) => setCustomer({ ...customer, phone: e.target.value })}
                    className="w-full neu-pressed rounded-xl pl-10 pr-3 py-3 text-sm text-white focus:outline-none"
                  />
                </div>
              </div>

              <button
                type="submit"
                disabled={selectedSeats.length === 0 || loadingPay}
                className="w-full py-3.5 rounded-xl bg-gradient-to-r from-amber-400 to-amber-500 hover:from-amber-300 hover:to-amber-400 disabled:opacity-40 disabled:cursor-not-allowed text-zinc-950 font-extrabold text-sm flex items-center justify-center gap-2 shadow-[0_8px_25px_rgba(245,158,11,0.3)] transition cursor-pointer"
              >
                {loadingPay ? 'Opening Cashfree...' : `Pay ₹${totalAmount} & Book`} <ArrowRight className="w-4 h-4" />
              </button>

              <p className="text-[11px] text-center text-zinc-500 flex items-center justify-center gap-1">
                <ShieldCheck className="w-3.5 h-3.5 text-emerald-400" /> Instant E-Ticket • Cashfree Sandbox
              </p>
            </form>
          </div>
        </div>
      </section>

      {/* Cashfree Sandbox Modal */}
      {sandboxModal && (
        <div className="fixed inset-0 z-50 bg-black/80 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="bg-white text-zinc-900 rounded-3xl max-w-sm w-full overflow-hidden shadow-2xl">
            <div className="bg-purple-700 text-white p-4 flex items-center justify-between">
              <div>
                <span className="text-[10px] uppercase tracking-widest bg-amber-400 text-zinc-950 font-extrabold px-2 py-0.5 rounded">
                  Cashfree Sandbox
                </span>
                <h4 className="font-bold text-base mt-1">{movie.theaterName}</h4>
              </div>
              <button onClick={() => setSandboxModal(null)} className="text-white/80 hover:text-white cursor-pointer">
                <X className="w-5 h-5" />
              </button>
            </div>
            <div className="p-5 space-y-4">
              <div className="flex justify-between items-center bg-zinc-100 p-3 rounded-xl">
                <span className="text-xs text-zinc-500">Order: {sandboxModal.orderId}</span>
                <span className="text-xl font-extrabold text-purple-700">₹{sandboxModal.amount}</span>
              </div>
              <div className="p-3 border border-purple-200 bg-purple-50 rounded-xl flex items-center gap-3">
                <CreditCard className="w-5 h-5 text-purple-700" />
                <div>
                  <p className="text-sm font-bold text-zinc-800">UPI / QR (Test Mode)</p>
                  <p className="text-xs text-zinc-500">testsuccess@gocash</p>
                </div>
              </div>
              <button
                onClick={completeSimulatedSandbox}
                disabled={loadingPay}
                className="w-full py-3 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white font-bold text-sm shadow-lg transition cursor-pointer"
              >
                {loadingPay ? 'Confirming...' : `Simulate Payment Success (₹${sandboxModal.amount})`}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Skeuomorphic Gold Cinema Ticket Modal */}
      {confirmedTicket && (
        <div className="fixed inset-0 z-50 bg-black/85 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="ticket-stub border-2 border-amber-500/40 rounded-3xl max-w-md w-full p-6 relative shadow-[0_25px_60px_rgba(0,0,0,0.95)]">
            <button
              onClick={() => setConfirmedTicket(null)}
              className="absolute top-4 right-4 w-8 h-8 rounded-full neu-btn flex items-center justify-center text-zinc-400 hover:text-white cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>

            <div className="text-center space-y-1.5 pb-4">
              <CheckCircle2 className="w-11 h-11 text-emerald-400 mx-auto" />
              <p className="text-[11px] uppercase tracking-[0.25em] text-amber-400 font-bold">
                Admit One • Official Pass
              </p>
              <h3 className="text-xl font-black text-white">{confirmedTicket.theaterName}</h3>
              <p className="text-xs text-zinc-400">Reengus, Jaipur • Est. 1981</p>
            </div>

            <div className="relative my-3 flex items-center">
              <div className="w-6 h-6 rounded-full bg-black -ml-9 border-r border-amber-500/40" />
              <div className="flex-1 border-t-2 border-dashed border-amber-500/30 mx-2" />
              <Scissors className="w-4 h-4 text-amber-500/50" />
              <div className="flex-1 border-t-2 border-dashed border-amber-500/30 mx-2" />
              <div className="w-6 h-6 rounded-full bg-black -mr-9 border-l border-amber-500/40" />
            </div>

            <div className="py-3 space-y-3 text-sm">
              <div className="text-center">
                <h4 className="text-2xl font-black text-amber-400 tracking-tight">{confirmedTicket.movieTitle}</h4>
              </div>

              <div className="neu-pressed rounded-2xl p-4 space-y-2">
                <div className="flex justify-between">
                  <span className="text-zinc-400">Ticket No.</span>
                  <span className="font-mono font-bold text-amber-400">{confirmedTicket.bookingId}</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-zinc-400">Guest</span>
                  <span className="text-white font-semibold">{confirmedTicket.customerName}</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-zinc-400">Show</span>
                  <span className="text-zinc-200 text-right text-xs">
                    {confirmedTicket.date} • {confirmedTicket.slot}
                  </span>
                </div>
                <div className="flex justify-between">
                  <span className="text-zinc-400">Seats</span>
                  <span className="text-white font-bold">{confirmedTicket.seats.join(', ')}</span>
                </div>
                <div className="flex justify-between border-t border-white/10 pt-2">
                  <span className="text-zinc-400">Total Paid</span>
                  <span className="text-emerald-400 font-extrabold">₹{confirmedTicket.totalAmount}</span>
                </div>
              </div>

              <div className="flex flex-col items-center pt-2">
                <div className="bg-white p-3 rounded-2xl shadow-lg">
                  <QRCodeSVG
  value={`${window.location.origin}/ticket/${confirmedTicket.bookingId}`}
  size={115}
/>
                </div>
                <span className="text-[11px] text-zinc-400 mt-2">Scan QR Code at Auditorium Gate</span>
              </div>
            </div>

            <button
              onClick={() => window.print()}
              className="w-full py-3 rounded-xl bg-gradient-to-r from-amber-400 to-amber-500 text-zinc-950 font-extrabold text-sm shadow-lg cursor-pointer"
            >
              Print / Save E-Ticket
            </button>
          </div>
        </div>
      )}

      <footer className="border-t border-white/[0.06] py-6 text-center text-xs text-zinc-500">
        © {new Date().getFullYear()} {movie.theaterName} (Since 1981) • {movie.city} • Crafted by{' '}
        <span className="text-amber-400 font-semibold">67 Technologies</span>
      </footer>
      {bookingClosedNotice && (
     <div className="fixed inset-0 z-50 bg-black/80 backdrop-blur-sm flex items-center justify-center p-4">
       <div className="neu-card rounded-3xl p-7 max-w-md w-full text-center space-y-4 border border-amber-500/30">
         <div className="w-14 h-14 rounded-2xl neu-pressed text-amber-400 flex items-center justify-center mx-auto text-2xl font-bold">
           !
         </div>
         <h3 className="text-xl font-extrabold text-white">
           Tickets Cannot Be Booked
         </h3>
         <p className="text-base font-bold text-amber-400">
           टिकट अभी बुक नहीं की जा सकती है।
         </p>
         <p className="text-xs text-zinc-400 leading-relaxed">
           This movie was previously screened at {movie.theaterName} and is currently displayed for showcase only. Online booking will open once the next show is scheduled by the cinema.
           <br />
           <span className="text-zinc-300 mt-1 block">
             यह फिल्म पहले थिएटर में प्रदर्शित की जा चुकी है। नया शो शुरू होने पर बुकिंग पुनः चालू की जाएगी।
           </span>
         </p>
         <button
           onClick={() => setBookingClosedNotice(false)}
           className="w-full py-3 rounded-xl bg-amber-500 hover:bg-amber-400 text-zinc-950 font-extrabold text-sm cursor-pointer"
         >
           OK / ठीक है
         </button>
       </div>
     </div>
   )}
   <CinemaCopilotWidget
        selectedDate={selectedDate}
        selectedSlot={selectedSlot}
        theaterName={movie.theaterName}
      />
    </div>
  );
}