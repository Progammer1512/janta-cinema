import React, { useState } from 'react';
import axios from 'axios';
import { MessageSquare, X, Send, Sparkles, ShieldCheck, Database } from 'lucide-react';

export default function CinemaCopilotWidget({ selectedDate, selectedSlot, theaterName }) {
  const [open, setOpen] = useState(false);
  const [input, setInput] = useState('');
  const [loading, setLoading] = useState(false);
  const [messages, setMessages] = useState([
    {
      sender: 'bot',
      mode: 'MCP_READY',
      text: `नमस्ते! मैं ${theaterName || "S. Kumar's Janta Cinema"} का AI Assistant हूँ। आप मुझसे शो टाइमिंग, खाली सीटें, रिफंड पॉलिसी, या अपना Ticket ID (जैसे TKT-123456) पूछ सकते हैं।`,
    },
  ]);

  const sendPrompt = async (customText) => {
    const text = (customText ?? input).trim();
    if (!text || loading) return;

    setMessages((prev) => [...prev, { sender: 'user', text }]);
    if (!customText) setInput('');
    setLoading(true);

    try {
      const res = await axios.post('/api/agent/chat', {
        message: text,
        date: selectedDate,
        slot: selectedSlot,
      });
      setMessages((prev) => [
        ...prev,
        {
          sender: 'bot',
          mode: res.data?.mode || 'MCP_DB_LOOKUP',
          text: res.data?.reply || 'Response received.',
        },
      ]);
    } catch {
      setMessages((prev) => [
        ...prev,
        { sender: 'bot', mode: 'ERROR', text: 'अभी सर्वर से संपर्क नहीं हो पा रहा है। कृपया कुछ देर बाद प्रयास करें।' },
      ]);
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="fixed bottom-5 right-5 z-50 font-sans">
      {!open ? (
        <button
          onClick={() => setOpen(true)}
          className="flex items-center gap-2.5 px-4 py-3 rounded-full bg-amber-400 hover:bg-amber-300 text-zinc-950 font-extrabold text-sm shadow-[0_10px_30px_rgba(245,158,11,0.45)] cursor-pointer transition"
        >
          <MessageSquare className="w-4 h-4" />
          <span>Cinema AI Copilot</span>
        </button>
      ) : (
        <div className="w-[340px] sm:w-[370px] bg-white text-zinc-900 rounded-3xl shadow-2xl border border-zinc-200 overflow-hidden flex flex-col">
          {/* Header */}
          <div className="bg-zinc-900 text-white px-4 py-3.5 flex items-center justify-between">
            <div className="flex items-center gap-2">
              <Sparkles className="w-4 h-4 text-amber-400" />
              <div>
                <h4 className="text-sm font-bold leading-tight">Janta Cinema Copilot</h4>
                <p className="text-[10px] text-emerald-400 font-medium">Live MCP + Policy Guardrails</p>
              </div>
            </div>
            <button onClick={() => setOpen(false)} className="text-zinc-400 hover:text-white cursor-pointer">
              <X className="w-5 h-5" />
            </button>
          </div>

          {/* Quick Demo Chips */}
          <div className="px-3 py-2 bg-zinc-50 border-b border-zinc-200 flex gap-1.5 overflow-x-auto">
            {['Kitni seats khali hain?', 'Refund policy kya hai?', 'Show timings?'].map((chip) => (
              <button
                key={chip}
                onClick={() => sendPrompt(chip)}
                className="text-[11px] font-semibold px-2.5 py-1 rounded-full bg-white border border-zinc-300 text-zinc-800 hover:border-amber-500 whitespace-nowrap cursor-pointer"
              >
                {chip}
              </button>
            ))}
          </div>

          {/* Messages */}
          <div className="p-3.5 space-y-3 max-h-72 overflow-y-auto bg-white">
            {messages.map((m, i) => (
              <div key={i} className={`flex flex-col ${m.sender === 'user' ? 'items-end' : 'items-start'}`}>
                <div
                  className={`px-3.5 py-2.5 rounded-2xl text-xs whitespace-pre-line leading-relaxed max-w-[88%] ${
                    m.sender === 'user'
                      ? 'bg-zinc-900 text-white font-medium'
                      : 'bg-zinc-100 text-zinc-900 border border-zinc-200'
                  }`}
                >
                  {m.text}
                </div>
                {m.sender === 'bot' && m.mode && (
                  <span className="text-[9px] text-zinc-500 mt-1 flex items-center gap-1 px-1">
                    {m.mode === 'DETERMINISTIC_POLICY' ? (
                      <>
                        <ShieldCheck className="w-3 h-3 text-emerald-600" /> Pre-written Policy Rule
                      </>
                    ) : (
                      <>
                        <Database className="w-3 h-3 text-amber-600" /> Live MCP Database Action
                      </>
                    )}
                  </span>
                )}
              </div>
            ))}
            {loading && <div className="text-[11px] text-zinc-400 px-1">Checking live database...</div>}
          </div>

          {/* Input */}
          <form
            onSubmit={(e) => {
              e.preventDefault();
              sendPrompt();
            }}
            className="p-2.5 border-t border-zinc-200 bg-zinc-50 flex items-center gap-2"
          >
            <input
              type="text"
              value={input}
              onChange={(e) => setInput(e.target.value)}
              placeholder="Ask about seats, shows, or TKT-..."
              className="flex-1 bg-white border border-zinc-300 rounded-xl px-3 py-2 text-xs text-zinc-900 focus:outline-none focus:border-amber-500"
            />
            <button
              type="submit"
              disabled={loading || !input.trim()}
              className="p-2 rounded-xl bg-amber-400 hover:bg-amber-300 disabled:opacity-40 text-zinc-950 cursor-pointer"
            >
              <Send className="w-4 h-4" />
            </button>
          </form>
        </div>
      )}
    </div>
  );
}