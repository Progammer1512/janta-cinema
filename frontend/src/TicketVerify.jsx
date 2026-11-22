import React, { useState, useEffect } from 'react';
import axios from 'axios';
import { CheckCircle2, AlertTriangle, MapPin, Calendar, Clock, ShieldCheck } from 'lucide-react';

const API = '/api';

export default function TicketVerify({ bookingId }) {
  const [ticket, setTicket] = useState(null);
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    axios
      .get(`${API}/ticket/${bookingId}`)
      .then((res) => {
        setTicket(res.data.ticket);
        setLoading(false);
      })
      .catch((err) => {
        setError(err.response?.data?.error || 'Unable to verify ticket! / टिकट सत्यापित नहीं हो सका!');
        setLoading(false);
      });
  }, [bookingId]);

  const handleGateCheckIn = async () => {
    try {
      const res = await axios.patch(`${API}/ticket/${bookingId}/checkin`);
      setTicket(res.data.ticket);
    } catch {
      alert('Failed to update check-in status');
    }
  };

  if (loading) {
    return (
      <div className="min-h-screen bg-[#111216] text-amber-400 flex items-center justify-center font-bold">
        Verifying Official Ticket...
      </div>
    );
  }

  if (error || !ticket) {
    return (
      <div className="min-h-screen bg-[#111216] text-zinc-100 flex items-center justify-center p-4">
        <div className="neu-card rounded-3xl p-8 max-w-sm w-full text-center space-y-4 border border-red-500/30">
          <AlertTriangle className="w-14 h-14 text-red-500 mx-auto" />
          <h2 className="text-xl font-black text-white">Invalid Ticket / अमान्य टिकट</h2>
          <p className="text-sm text-zinc-400">{error}</p>
        </div>
      </div>
    );
  }

  // Format seat summary in both English and Hindi
  const sortedSeats = [...ticket.seats].sort();
  const isMultiple = sortedSeats.length > 1;

  const englishSeatText = isMultiple
    ? `Seat No. ${sortedSeats[0]} to ${sortedSeats[sortedSeats.length - 1]} (${sortedSeats.length} Seats)`
    : `Seat No. ${sortedSeats[0]} (1 Seat)`;

  const hindiSeatText = isMultiple
    ? `सीट नंबर ${sortedSeats[0]} से लेकर ${sortedSeats[sortedSeats.length - 1]} तक (${sortedSeats.length} सीटें)`
    : `सीट नंबर ${sortedSeats[0]} (1 सीट)`;

  return (
    <div className="min-h-screen bg-[#111216] text-zinc-100 flex items-center justify-center p-4">
      <div className="neu-card rounded-3xl max-w-md w-full p-6 sm:p-8 space-y-5 border border-amber-500/30">
        {/* Top Cinema Header */}
        <div className="text-center space-y-2 border-b border-white/10 pb-5">
          <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-emerald-500/15 border border-emerald-500/30 text-emerald-400 text-xs font-extrabold uppercase tracking-wider">
            <CheckCircle2 className="w-4 h-4" /> Verified Official Ticket
          </div>
          <h1 className="text-2xl font-black text-white pt-1">S. Kumar's Janta Cinema</h1>
          <p className="text-xs text-zinc-400 flex items-center justify-center gap-1">
            <MapPin className="w-3.5 h-3.5 text-amber-400" /> Reengus, Jaipur, Rajasthan • Since 1981
          </p>
        </div>

        {/* Bilingual English + Hindi Statement Banner */}
        <div className="bg-amber-500/10 border border-amber-500/30 rounded-2xl p-4 text-center space-y-2.5">
          <p className="text-sm sm:text-base font-bold text-white leading-snug">
            This is an official ticket of <span className="text-amber-400">S. Kumar's Janta Cinema</span> for{' '}
            <span className="text-emerald-400 underline decoration-emerald-500/40">{englishSeatText}</span>.
          </p>

          <div className="border-t border-amber-500/20 pt-2">
            <p className="text-sm sm:text-base font-semibold text-zinc-200 leading-snug">
              यह <span className="text-amber-400">एस. कुमार जनता सिनेमा</span> का आधिकारिक टिकट है, जो{' '}
              <span className="text-emerald-400 font-bold">{hindiSeatText}</span> के लिए मान्य है।
            </p>
          </div>

          <p className="text-[11px] text-zinc-400 pt-1">
            All Booked Seats / कुल सीटें: <span className="text-white font-semibold">{sortedSeats.join(', ')}</span>
          </p>
        </div>

        {/* Movie Info */}
        <div className="text-center">
          <p className="text-[11px] uppercase tracking-widest text-zinc-400">Movie / फ़िल्म</p>
          <h2 className="text-2xl font-black text-amber-400 mt-0.5">{ticket.movieTitle}</h2>
        </div>

        {/* Full Ticket Details */}
        <div className="neu-pressed rounded-2xl p-4 space-y-2.5 text-sm">
          <div className="flex justify-between">
            <span className="text-zinc-400">Ticket ID</span>
            <span className="font-mono font-bold text-amber-400">{ticket.bookingId}</span>
          </div>
          <div className="flex justify-between">
            <span className="text-zinc-400">Guest Name</span>
            <span className="text-white font-semibold">{ticket.customerName}</span>
          </div>
          <div className="flex justify-between">
            <span className="text-zinc-400">Mobile</span>
            <span className="text-zinc-200">{ticket.customerPhone}</span>
          </div>
          <div className="flex justify-between">
            <span className="text-zinc-400 flex items-center gap-1">
              <Calendar className="w-3.5 h-3.5 text-amber-400" /> Show Date
            </span>
            <span className="text-white font-medium">{ticket.date}</span>
          </div>
          <div className="flex justify-between">
            <span className="text-zinc-400 flex items-center gap-1">
              <Clock className="w-3.5 h-3.5 text-amber-400" /> Show Timing
            </span>
            <span className="text-amber-400 font-semibold">{ticket.slot}</span>
          </div>
          <div className="flex justify-between border-t border-white/10 pt-2">
            <span className="text-zinc-400">Amount Paid</span>
            <span className="text-emerald-400 font-extrabold">₹{ticket.totalAmount} (PAID)</span>
          </div>
        </div>

        {/* Gatekeeper Entry Check-In Button */}
        {ticket.checkedIn ? (
          <div className="p-3.5 rounded-2xl bg-amber-500/15 border border-amber-500/30 text-center text-xs text-amber-300 font-bold">
            ✓ Gate Entry Completed / प्रवेश हो चुका है ({ticket.checkedInAt || 'Verified'})
          </div>
        ) : (
          <button
            onClick={handleGateCheckIn}
            className="w-full py-3.5 rounded-xl bg-gradient-to-r from-emerald-500 to-emerald-600 hover:from-emerald-400 hover:to-emerald-500 text-zinc-950 font-extrabold text-sm shadow-lg transition cursor-pointer"
          >
            Allow Entry & Mark Checked-In / प्रवेश दें ✓
          </button>
        )}

        <p className="text-[11px] text-center text-zinc-500 flex items-center justify-center gap-1">
          <ShieldCheck className="w-3.5 h-3.5 text-emerald-400" /> Verified by S. Kumar's Janta Cinema System
        </p>
      </div>
    </div>
  );
}