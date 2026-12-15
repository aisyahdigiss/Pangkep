import { useState } from "react";
import { ArrowRight, Compass, Send, Sparkles } from "lucide-react";
import { api } from "../api";
import type { Place } from "../types";

interface AssistantViewProps {
  onSelectPlace: (place: Place) => void;
}

interface ChatEntry {
  id: string;
  role: "user" | "assistant";
  text: string;
  recommendedPlaces?: Place[];
}

const STARTER_PROMPTS = [
  "Rekomendasikan wisata keluarga di Pangkep dengan anggaran hemat.",
  "Buatkan itinerary 2 hari untuk alam karst, kuliner, dan belanja UMKM.",
  "Apa saja agenda event, festival, atau budaya lokal Pangkep?",
  "Rekomendasikan oleh-oleh UMKM dan kuliner khas Pangkep.",
];

export function AssistantView({ onSelectPlace }: AssistantViewProps) {
  const [messages, setMessages] = useState<ChatEntry[]>([
    {
      id: "welcome",
      role: "assistant",
      text: "Halo! Saya Smart Travel Assistant ExplorePangkep. Saya dapat membantu menyusun rencana perjalanan sesuai durasi, minat, serta anggaran Anda, dan menjawab informasi destinasi, kuliner, budaya, event, maupun UMKM lokal berdasarkan katalog resmi aplikasi.",
    },
  ]);
  const [input, setInput] = useState("");
  const [loading, setLoading] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const sendMessage = async (textToSend: string) => {
    const clean = textToSend.trim();
    if (!clean || loading) return;

    const userMsg: ChatEntry = {
      id: `u-${Date.now()}`,
      role: "user",
      text: clean,
    };

    const priorHistory = messages
      .filter((m) => m.id !== "welcome")
      .map((m) => ({ role: m.role, text: m.text }));

    setMessages((prev) => [...prev, userMsg]);
    setInput("");
    setErrorMsg(null);
    setLoading(true);

    try {
      const res = await api.assistantChat({
        message: clean,
        history: priorHistory,
      });
      setMessages((prev) => [
        ...prev,
        {
          id: `a-${Date.now()}`,
          role: "assistant",
          text: res.reply,
          recommendedPlaces: res.recommendedPlaces,
        },
      ]);
    } catch (err) {
      setErrorMsg(
        err instanceof Error
          ? err.message
          : "Terjadi kendala saat menghubungi asisten perjalanan."
      );
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="mx-auto max-w-4xl space-y-6 pb-10">
      <div>
        <span className="text-xs font-semibold text-[#075B43]">
          Smart Travel Assistant · Berbasis Data Katalog Pangkep
        </span>
        <h1 className="mt-1 text-2xl font-extrabold tracking-tight text-[#172B25] md:text-3xl">
          Tanya Rencana &amp; Rekomendasi Pangkep
        </h1>
        <p className="mt-1 text-sm text-[#64748B]">
          Jawaban disusun langsung dari data destinasi, kuliner, UMKM, budaya, dan event di ExplorePangkep tanpa mengarang informasi yang belum tersedia.
        </p>
      </div>

      {/* Starter Prompts */}
      <div className="flex flex-wrap gap-2">
        {STARTER_PROMPTS.map((q) => (
          <button
            key={q}
            type="button"
            disabled={loading}
            onClick={() => sendMessage(q)}
            className="min-h-[40px] rounded-xl border border-[#172B25]/10 bg-white px-3.5 py-2 text-xs font-semibold text-[#172B25] transition-colors hover:border-[#075B43]/40 hover:bg-[#EAF4EF] disabled:opacity-50"
          >
            {q}
          </button>
        ))}
      </div>

      {/* Conversation Box */}
      <div className="flex flex-col overflow-hidden rounded-3xl border border-[#172B25]/8 bg-white shadow-sm">
        <div className="max-h-[480px] min-h-[340px] space-y-5 overflow-y-auto p-5 md:p-6">
          {messages.map((msg) => (
            <div
              key={msg.id}
              className={`flex flex-col ${
                msg.role === "user" ? "items-end" : "items-start"
              }`}
            >
              <div
                className={`max-w-[88%] rounded-2xl px-4 py-3 text-sm leading-relaxed whitespace-pre-line md:max-w-[78%] ${
                  msg.role === "user"
                    ? "bg-[#075B43] text-white"
                    : "bg-[#F5F5F0] text-[#172B25]"
                }`}
              >
                {msg.role === "assistant" && (
                  <div className="mb-1 flex items-center gap-1.5 text-xs font-bold text-[#075B43]">
                    <Sparkles className="h-3.5 w-3.5" />
                    <span>Asisten ExplorePangkep</span>
                  </div>
                )}
                {msg.text}
              </div>

              {msg.recommendedPlaces && msg.recommendedPlaces.length > 0 && (
                <div className="mt-3 grid w-full max-w-[92%] grid-cols-1 gap-2.5 sm:grid-cols-2">
                  {msg.recommendedPlaces.map((p) => (
                    <button
                      key={p.id}
                      type="button"
                      onClick={() => onSelectPlace(p)}
                      className="flex items-center gap-3 rounded-xl border border-[#172B25]/10 bg-white p-2.5 text-left transition-all hover:border-[#075B43]/40 hover:shadow-sm"
                    >
                      <img
                        src={p.image_url}
                        alt={p.name}
                        referrerPolicy="no-referrer"
                        className="h-14 w-16 shrink-0 rounded-lg object-cover"
                      />
                      <div className="min-w-0 flex-1">
                        <p className="truncate text-xs font-bold text-[#172B25]">{p.name}</p>
                        <p className="truncate text-[11px] text-[#64748B]">
                          {p.category_label} · Kec. {p.region}
                        </p>
                      </div>
                      <ArrowRight className="h-4 w-4 shrink-0 text-[#075B43]" />
                    </button>
                  ))}
                </div>
              )}
            </div>
          ))}

          {loading && (
            <div className="flex items-center gap-2 text-xs font-medium text-[#075B43]">
              <Compass className="h-4 w-4 animate-spin" />
              <span>Menelusuri katalog wisata, event &amp; UMKM Pangkep...</span>
            </div>
          )}

          {errorMsg && (
            <div className="rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-xs font-medium text-red-700">
              {errorMsg}
            </div>
          )}
        </div>

        <form
          onSubmit={(e) => {
            e.preventDefault();
            sendMessage(input);
          }}
          className="flex items-center gap-2 border-t border-[#172B25]/8 bg-[#F5F5F0] p-3"
        >
          <input
            type="text"
            value={input}
            onChange={(e) => setInput(e.target.value)}
            placeholder="Tanyakan wisata, durasi, budget, kuliner, event, atau UMKM Pangkep..."
            className="h-11 flex-1 rounded-xl border border-[#172B25]/12 bg-white px-4 text-sm text-[#172B25] placeholder:text-[#64748B] focus:border-[#075B43] focus:outline-none"
          />
          <button
            type="submit"
            disabled={loading || !input.trim()}
            className="inline-flex min-h-[44px] items-center gap-2 rounded-xl bg-[#075B43] px-5 text-sm font-semibold text-white hover:bg-[#047857] disabled:opacity-50"
          >
            <Send className="h-4 w-4" />
            <span className="hidden sm:inline">Kirim</span>
          </button>
        </form>
      </div>
    </div>
  );
}
