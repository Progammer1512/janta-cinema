import React, { useState, useEffect } from 'react';
import axios from 'axios';
import { Lock, LayoutDashboard, LogOut, Upload } from 'lucide-react';

const API = '/api';

export default function AdminPortal({ movie, setMovie }) {
  const [adminAuth, setAdminAuth] = useState(() => sessionStorage.getItem('jc_admin') === 'true');
  const [adminPass, setAdminPass] = useState('');
  const [bookings, setBookings] = useState([]);
  const [editForm, setEditForm] = useState(movie);
  const [savedNotice, setSavedNotice] = useState(false);

  const fetchAdminBookings = async () => {
    try {
      const res = await axios.get(`${API}/admin/bookings`);
      setBookings(res.data.bookings || []);
    } catch {
      setBookings([]);
    }
  };

  useEffect(() => {
    setEditForm(movie);
    if (adminAuth) fetchAdminBookings();
  }, [movie, adminAuth]);

  if (!adminAuth) {
    return (
      <div className="min-h-screen bg-[#111216] text-zinc-100 flex items-center justify-center p-4">
        <form
          onSubmit={(e) => {
            e.preventDefault();
            if (adminPass === 'admin123') {
              sessionStorage.setItem('jc_admin', 'true');
              setAdminAuth(true);
            } else {
              alert('Galat Password! (Default: admin123)');
            }
          }}
          className="neu-card rounded-3xl p-8 max-w-sm w-full space-y-5"
        >
          <div className="w-14 h-14 rounded-2xl neu-pressed flex items-center justify-center text-amber-400 mx-auto">
            <Lock className="w-6 h-6" />
          </div>
          <div className="text-center">
            <h2 className="text-xl font-bold text-white">Janta Cinema Admin</h2>
            <p className="text-xs text-zinc-400 mt-1">Owner Control Portal • Reengus</p>
          </div>
          <input
            type="password"
            placeholder="Enter Admin Password"
            value={adminPass}
            onChange={(e) => setAdminPass(e.target.value)}
            className="w-full neu-pressed rounded-xl px-4 py-3 text-sm text-white focus:outline-none"
          />
          <button
            type="submit"
            className="w-full py-3 rounded-xl bg-gradient-to-r from-amber-400 to-amber-500 text-zinc-950 font-extrabold text-sm shadow-lg cursor-pointer"
          >
            Login to Dashboard
          </button>
        </form>
      </div>
    );
  }

  const handlePosterFileUpload = (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = (event) => {
      const img = new Image();
      img.onload = () => {
        const canvas = document.createElement('canvas');
        const MAX_WIDTH = 650;
        const scale = MAX_WIDTH / img.width;
        canvas.width = MAX_WIDTH;
        canvas.height = img.height * scale;
        const ctx = canvas.getContext('2d');
        ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
        setEditForm((prev) => ({ ...prev, posterUrl: canvas.toDataURL('image/jpeg', 0.82) }));
      };
      img.src = event.target.result;
    };
    reader.readAsDataURL(file);
  };

const handleSaveAdmin = async (e) => {
    e.preventDefault();
    // Agar user ne sirf filename likha hai (jaise movie-poster.jpg), to aage '/' laga dein
    let cleanPoster = (editForm.posterUrl || '').trim();
    if (
   cleanPoster &&
   !cleanPoster.startsWith('http') &&
   !cleanPoster.startsWith('/') &&
   !cleanPoster.startsWith('data:image')
 ) {
   cleanPoster = '/' + cleanPoster;
 }
    const payload = { ...editForm, posterUrl: cleanPoster || '/movie-poster.jpg' };

    try {
      const res = await axios.put(`${API}/admin/movie`, payload);
      setMovie(res.data.movie);
      setEditForm(res.data.movie);
      setSavedNotice(true);
      setTimeout(() => setSavedNotice(false), 3000);
    } catch (err) {
      alert('Save Error: ' + (err.response?.data?.error || err.message));
    }
  };

  return (
    <div className="min-h-screen bg-[#111216] text-zinc-100">
      <header className="bg-[#111216]/90 backdrop-blur-md border-b border-white/5 sticky top-0 z-30">
        <div className="max-w-7xl mx-auto px-6 py-4 flex items-center justify-between">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl neu-btn flex items-center justify-center text-amber-400">
              <LayoutDashboard className="w-5 h-5" />
            </div>
            <div>
              <h1 className="font-bold text-white text-lg">{movie.theaterName} — Admin</h1>
              <p className="text-xs text-zinc-400">{movie.city} • 500 Seats</p>
            </div>
          </div>
          <div className="flex items-center gap-3">
            <a href="/" target="_blank" rel="noreferrer" className="neu-btn px-4 py-2 rounded-xl text-xs text-amber-400 font-semibold">
              Open Public Site ↗
            </a>
            <button
              onClick={() => {
                sessionStorage.removeItem('jc_admin');
                setAdminAuth(false);
              }}
              className="neu-btn px-4 py-2 rounded-xl text-xs text-red-400 flex items-center gap-1 cursor-pointer"
            >
              <LogOut className="w-3.5 h-3.5" /> Logout
            </button>
          </div>
        </div>
      </header>

      <main className="max-w-7xl mx-auto px-6 py-8 space-y-8">
        <div className="grid sm:grid-cols-3 gap-6">
          <div className="neu-card rounded-2xl p-6">
            <p className="text-xs text-zinc-400 uppercase tracking-wider">Total Bookings</p>
            <p className="text-3xl font-extrabold text-white mt-2">{bookings.length}</p>
          </div>
          <div className="neu-card rounded-2xl p-6">
            <p className="text-xs text-zinc-400 uppercase tracking-wider">Seats Booked</p>
            <p className="text-3xl font-extrabold text-amber-400 mt-2">
              {bookings.reduce((s, b) => s + b.seats.length, 0)} / 500
            </p>
          </div>
          <div className="neu-card rounded-2xl p-6">
            <p className="text-xs text-zinc-400 uppercase tracking-wider">Total Revenue</p>
            <p className="text-3xl font-extrabold text-emerald-400 mt-2">
              ₹{bookings.reduce((s, b) => s + b.totalAmount, 0)}
            </p>
          </div>
        </div>

        <form onSubmit={handleSaveAdmin} className="neu-card rounded-3xl p-6 space-y-5">
          <div className="flex items-center justify-between border-b border-white/5 pb-4">
            <h2 className="text-lg font-bold text-white">Currently Running Movie & Ticket Rate</h2>
            {savedNotice && (
              <span className="text-xs bg-emerald-500/20 text-emerald-400 px-3 py-1 rounded-full font-semibold">
                ✓ Updated Live!
              </span>
            )}
          </div>

<div className="neu-pressed rounded-2xl p-4 flex flex-wrap items-center justify-between gap-4">
            <div>
              <p className="text-sm font-bold text-white">Online Ticket Booking Status</p>
              <p className="text-xs text-zinc-400">
                {editForm.bookingOpen
                  ? 'LIVE: Customers can book tickets right now.'
                  : 'PAUSED: Showcasing movie only. Customers see "Tickets cannot be booked" message.'}
              </p>
            </div>
            <button
              type="button"
              onClick={() => setEditForm({ ...editForm, bookingOpen: !editForm.bookingOpen })}
              className={`px-5 py-2.5 rounded-xl font-extrabold text-xs transition cursor-pointer ${
                editForm.bookingOpen
                  ? 'bg-emerald-500 text-zinc-950 shadow-lg'
                  : 'bg-red-500/20 text-red-400 border border-red-500/40'
              }`}
            >
              {editForm.bookingOpen ? '● BOOKING OPEN (Click to Stop)' : '○ BOOKING CLOSED (Click to Start)'}
            </button>
          </div>

          <div className="grid md:grid-cols-3 gap-4">
            <div>
              <label className="text-xs text-zinc-400 block mb-1.5">Movie Title</label>
              <input
                type="text"
                value={editForm.title}
                onChange={(e) => setEditForm({ ...editForm, title: e.target.value })}
                className="w-full neu-pressed rounded-xl px-3.5 py-2.5 text-sm text-white focus:outline-none"
              />
            </div>
            <div>
              <label className="text-xs text-zinc-400 block mb-1.5">Genre</label>
              <input
                type="text"
                value={editForm.genre}
                onChange={(e) => setEditForm({ ...editForm, genre: e.target.value })}
                className="w-full neu-pressed rounded-xl px-3.5 py-2.5 text-sm text-white focus:outline-none"
              />
            </div>
            <div>
  <label className="mt-2 inline-flex items-center gap-2 px-3.5 py-2 rounded-xl neu-btn text-amber-400 font-bold text-xs cursor-pointer">
                <Upload className="w-3.5 h-3.5" />
                Upload Poster from Folder
                <input
                  type="file"
                  accept="image/*"
                  onChange={handlePosterFileUpload}
                  className="hidden"
                />
              </label>
  <input
    type="text"
    placeholder="/movie-poster.jpg"
    value={editForm.posterUrl}
    onChange={(e) => setEditForm({ ...editForm, posterUrl: e.target.value })}
    className="w-full neu-pressed rounded-xl px-3.5 py-2.5 text-sm text-white focus:outline-none"
  />
</div>
            <div>
              <label className="text-xs text-zinc-400 block mb-1.5">Uniform Ticket Rate (₹)</label>
              <input
                type="number"
                value={editForm.pricing?.prime ?? 250}
                onChange={(e) =>
                  setEditForm({
                    ...editForm,
                    pricing: { prime: Number(e.target.value), normal: Number(e.target.value) },
                  })
                }
                className="w-full neu-pressed rounded-xl px-3.5 py-2.5 text-sm text-white focus:outline-none"
              />
            </div>
            <div className="md:col-span-2">
              <label className="text-xs text-zinc-400 block mb-1.5">Movie Storyline</label>
              <input
                type="text"
                value={editForm.storyline}
                onChange={(e) => setEditForm({ ...editForm, storyline: e.target.value })}
                className="w-full neu-pressed rounded-xl px-3.5 py-2.5 text-sm text-white focus:outline-none"
              />
            </div>
          </div>

          <button
            type="submit"
            className="px-6 py-2.5 rounded-xl bg-amber-500 hover:bg-amber-400 text-zinc-950 font-bold text-sm transition cursor-pointer"
          >
            Save & Publish Changes
          </button>
        </form>

        <div className="neu-card rounded-3xl p-6">
          <h2 className="text-lg font-bold text-white mb-4">Customer Ticket Bookings</h2>
          {bookings.length === 0 ? (
            <p className="text-sm text-zinc-500">No bookings recorded yet.</p>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left text-sm">
                <thead className="text-xs text-zinc-400 border-b border-white/10">
                  <tr>
                    <th className="pb-3">Ticket ID</th>
                    <th className="pb-3">Customer</th>
                    <th className="pb-3">Date & Show</th>
                    <th className="pb-3">Seats</th>
                    <th className="pb-3">Paid</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-white/5">
                  {bookings.map((b) => (
                    <tr key={b.bookingId}>
                      <td className="py-3 font-mono font-bold text-amber-400">{b.bookingId}</td>
                      <td className="py-3">
                        <div className="font-semibold text-white">{b.customerName}</div>
                        <div className="text-xs text-zinc-400">{b.customerPhone}</div>
                      </td>
                      <td className="py-3">
                        <div>{b.date}</div>
                        <div className="text-xs text-zinc-400">{b.slot}</div>
                      </td>
                      <td className="py-3 font-semibold">{b.seats.join(', ')}</td>
                      <td className="py-3 font-bold text-emerald-400">₹{b.totalAmount}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      </main>
    </div>
  );
}