"use client";

import { useRef, useEffect, useState } from "react";
import { Send, Trash2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Avatar } from "@/components/ui/avatar";
import { useRealtimeChat } from "@/hooks/use-realtime-chat";
import { useAuthStore } from "@/store/auth.store";
import { timeAgo } from "@/utils/date";
import { cn } from "@/lib/utils";

interface PoolChatProps {
  poolId: string;
  isManager?: boolean;
}

export function PoolChat({ poolId, isManager = false }: PoolChatProps) {
  const { user } = useAuthStore();
  const [input, setInput] = useState("");
  const bottomRef = useRef<HTMLDivElement>(null);

  const { messages, isConnected, sendMessage, deleteMessage } = useRealtimeChat({
    poolId,
    userId: user?.id ?? "",
    initialMessages: [],
  });

  // Scroll to bottom on new messages
  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [messages]);

  const handleSend = async () => {
    const content = input.trim();
    if (!content || !user) return;
    setInput("");
    await sendMessage(content, user.id);
  };

  const handleKeyDown = (e: React.KeyboardEvent<HTMLTextAreaElement>) => {
    if (e.key === "Enter" && !e.shiftKey) {
      e.preventDefault();
      handleSend();
    }
  };

  return (
    <div className="flex flex-col h-[500px] rounded-xl border border-surface-border bg-surface-card overflow-hidden">
      {/* Header */}
      <div className="flex items-center justify-between px-4 py-3 border-b border-surface-border">
        <h3 className="font-semibold text-sm text-white">Chat de la porra</h3>
        <div className="flex items-center gap-1.5">
          <span className={cn(
            "h-2 w-2 rounded-full",
            isConnected ? "bg-pitch-400 animate-pulse" : "bg-gray-500"
          )} />
          <span className="text-xs text-gray-500">{isConnected ? "Conectado" : "Desconectado"}</span>
        </div>
      </div>

      {/* Messages */}
      <div className="flex-1 overflow-y-auto p-4 space-y-4">
        {!messages.length && (
          <p className="text-center text-sm text-gray-600 mt-8">
            ¡Sé el primero en escribir algo!
          </p>
        )}
        {messages.map((msg) => {
          const isOwn = msg.user_id === user?.id;
          return (
            <div
              key={msg.id}
              className={cn(
                "flex items-start gap-2.5",
                isOwn && "flex-row-reverse"
              )}
            >
              <Avatar
                src={msg.author?.avatar_url}
                name={msg.author?.display_name ?? msg.author?.username ?? ""}
                size="xs"
              />
              <div className={cn("max-w-[70%]", isOwn && "items-end flex flex-col")}>
                <div className="flex items-baseline gap-2 mb-1">
                  <span className="text-xs font-medium text-gray-400">
                    {isOwn ? "Tú" : (msg.author?.display_name ?? msg.author?.username)}
                  </span>
                  <span className="text-[10px] text-gray-600">{timeAgo(msg.created_at)}</span>
                </div>
                <div
                  className={cn(
                    "rounded-2xl px-3.5 py-2 text-sm",
                    isOwn
                      ? "bg-brand-500/20 text-white rounded-tr-sm"
                      : "bg-surface-hover text-gray-200 rounded-tl-sm"
                  )}
                >
                  {msg.content}
                </div>
                {(isOwn || isManager) && (
                  <button
                    onClick={() => deleteMessage(msg.id)}
                    className="mt-1 text-gray-600 hover:text-red-400 transition-colors"
                  >
                    <Trash2 className="h-3 w-3" />
                  </button>
                )}
              </div>
            </div>
          );
        })}
        <div ref={bottomRef} />
      </div>

      {/* Input */}
      <div className="border-t border-surface-border p-3">
        <div className="flex items-end gap-2">
          <textarea
            value={input}
            onChange={(e) => setInput(e.target.value)}
            onKeyDown={handleKeyDown}
            placeholder="Escribe un mensaje... (Enter para enviar)"
            rows={1}
            className="flex-1 resize-none rounded-lg border border-surface-border bg-surface-hover px-3 py-2 text-sm text-white placeholder:text-gray-500 focus:border-brand-500 focus:ring-1 focus:ring-brand-500 focus:outline-none max-h-24"
            style={{ minHeight: "38px" }}
          />
          <Button
            size="icon"
            onClick={handleSend}
            disabled={!input.trim()}
          >
            <Send className="h-4 w-4" />
          </Button>
        </div>
      </div>
    </div>
  );
}
