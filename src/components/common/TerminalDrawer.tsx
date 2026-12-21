import { Terminal as TerminalIcon, X, Trash2, Send, Loader2 } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { executeTerminalCommand } from "../../services/backend";

interface TerminalEntry {
  command: string;
  output: string;
  isError: boolean;
  timestamp: string;
}

interface TerminalDrawerProps {
  isOpen: boolean;
  onClose: () => void;
}

export function TerminalDrawer({ isOpen, onClose }: TerminalDrawerProps) {
  const [input, setInput] = useState("");
  const [history, setHistory] = useState<TerminalEntry[]>([
    {
      command: "syswatch --welcome",
      output: "SysWatch Embedded Terminal ready. Type any shell command (e.g. 'uname -a', 'ip a', 'ping -c 2 1.1.1.1').",
      isError: false,
      timestamp: new Date().toLocaleTimeString(),
    },
  ]);
  const [running, setRunning] = useState(false);
  const bottomRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (isOpen) {
      inputRef.current?.focus();
    }
  }, [isOpen]);

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [history]);

  if (!isOpen) {
    return null;
  }

  const handleRun = async (e: React.FormEvent) => {
    e.preventDefault();
    const cmd = input.trim();
    if (!cmd || running) return;

    if (cmd === "clear") {
      setHistory([]);
      setInput("");
      return;
    }

    setInput("");
    setRunning(true);
    const time = new Date().toLocaleTimeString();

    try {
      const output = await executeTerminalCommand(cmd);
      setHistory((prev) => [...prev, { command: cmd, output, isError: false, timestamp: time }]);
    } catch (err) {
      const errorMsg = err instanceof Error ? err.message : String(err);
      setHistory((prev) => [...prev, { command: cmd, output: errorMsg, isError: true, timestamp: time }]);
    } finally {
      setRunning(false);
      inputRef.current?.focus();
    }
  };

  return (
    <div className="absolute inset-x-0 bottom-0 z-50 flex h-72 flex-col border-t border-zinc-800 bg-zinc-950/95 shadow-2xl backdrop-blur">
      <div className="flex h-10 shrink-0 items-center justify-between border-b border-zinc-800 px-4 bg-zinc-900/80">
        <div className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-emerald-400">
          <TerminalIcon className="h-4 w-4" aria-hidden="true" />
          SysWatch Terminal
        </div>
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => setHistory([])}
            title="Clear terminal history"
            className="rounded p-1 text-zinc-400 hover:bg-zinc-800 hover:text-zinc-200"
          >
            <Trash2 className="h-4 w-4" />
          </button>
          <button
            type="button"
            onClick={onClose}
            title="Close terminal (Esc)"
            className="rounded p-1 text-zinc-400 hover:bg-zinc-800 hover:text-zinc-200"
          >
            <X className="h-4 w-4" />
          </button>
        </div>
      </div>

      <div className="flex-1 overflow-y-auto p-4 font-mono text-xs space-y-3">
        {history.map((entry, idx) => (
          <div key={idx} className="space-y-1">
            <div className="flex items-center gap-2 text-zinc-400">
              <span className="text-emerald-400">$</span>
              <span className="text-zinc-200 font-semibold">{entry.command}</span>
              <span className="text-[10px] text-zinc-600 ml-auto">{entry.timestamp}</span>
            </div>
            <pre className={`whitespace-pre-wrap break-all pl-4 ${entry.isError ? "text-rose-400" : "text-zinc-300"}`}>
              {entry.output}
            </pre>
          </div>
        ))}
        <div ref={bottomRef} />
      </div>

      <form onSubmit={handleRun} className="flex items-center border-t border-zinc-800 bg-zinc-900 px-4 py-2">
        <span className="font-mono text-xs font-bold text-emerald-400 mr-2">$</span>
        <input
          ref={inputRef}
          type="text"
          value={input}
          onChange={(e) => setInput(e.target.value)}
          placeholder="Enter shell command (e.g. uname -a, ip a, ping...)"
          disabled={running}
          className="flex-1 bg-transparent font-mono text-xs text-zinc-100 placeholder-zinc-600 focus:outline-none"
        />
        <button
          type="submit"
          disabled={running || !input.trim()}
          className="ml-2 inline-flex items-center gap-1 rounded bg-emerald-500/20 px-3 py-1 font-mono text-xs font-medium text-emerald-300 hover:bg-emerald-500/30 disabled:opacity-50"
        >
          {running ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Send className="h-3.5 w-3.5" />}
          Run
        </button>
      </form>
    </div>
  );
}
