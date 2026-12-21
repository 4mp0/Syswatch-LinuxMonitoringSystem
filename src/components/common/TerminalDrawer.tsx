import { Terminal as TerminalIcon, X, Trash2, Send, Loader2, Square, Activity } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { executeTerminalCommand, isOpencodeRunning } from "../../services/backend";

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
      output: "SysWatch Embedded Terminal ready. Type any shell command (e.g. 'uname -a', 'ip a', 'opencode', 'ping').",
      isError: false,
      timestamp: new Date().toLocaleTimeString(),
    },
  ]);
  const [running, setRunning] = useState(false);
  const [activeCommand, setActiveCommand] = useState<string | null>(null);
  const [opencodeActive, setOpencodeActive] = useState(false);
  
  const bottomRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);
  const cancelRef = useRef(false);

  // Poll OpenCode process status while terminal drawer is open
  useEffect(() => {
    if (!isOpen) return;

    let mounted = true;
    const checkOpencode = async () => {
      try {
        const active = await isOpencodeRunning();
        if (mounted) {
          setOpencodeActive(active);
        }
      } catch {
        if (mounted) {
          setOpencodeActive(false);
        }
      }
    };

    void checkOpencode();
    const interval = setInterval(checkOpencode, 3000);

    return () => {
      mounted = false;
      clearInterval(interval);
    };
  }, [isOpen]);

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

  const handleRun = async (e?: React.FormEvent) => {
    if (e) e.preventDefault();
    const cmd = input.trim();
    if (!cmd || running) return;

    if (cmd === "clear") {
      setHistory([]);
      setInput("");
      return;
    }

    setInput("");
    setRunning(true);
    setActiveCommand(cmd);
    cancelRef.current = false;
    const time = new Date().toLocaleTimeString();

    try {
      const output = await executeTerminalCommand(cmd);
      if (!cancelRef.current) {
        setHistory((prev) => [...prev, { command: cmd, output, isError: false, timestamp: time }]);
      }
    } catch (err) {
      if (!cancelRef.current) {
        const errorMsg = err instanceof Error ? err.message : String(err);
        setHistory((prev) => [...prev, { command: cmd, output: errorMsg, isError: true, timestamp: time }]);
      }
    } finally {
      if (!cancelRef.current) {
        setRunning(false);
        setActiveCommand(null);
        inputRef.current?.focus();
      }
    }
  };

  const handleInterrupt = () => {
    cancelRef.current = true;
    setRunning(false);
    const time = new Date().toLocaleTimeString();
    setHistory((prev) => [
      ...prev,
      {
        command: activeCommand ?? "command",
        output: "^C (Process interrupted by user)",
        isError: true,
        timestamp: time,
      },
    ]);
    setActiveCommand(null);
    inputRef.current?.focus();
  };

  const handleKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if ((e.ctrlKey || e.metaKey) && e.key === "c" && running) {
      e.preventDefault();
      handleInterrupt();
    }
  };

  return (
    <div id="terminal-drawer" role="region" aria-label="Embedded terminal" className="flex h-64 shrink-0 flex-col border-t border-zinc-800 bg-zinc-950">
      <div className="flex h-10 shrink-0 items-center justify-between border-b border-zinc-800 px-4 bg-zinc-900/80">
        <div className="flex items-center gap-3 text-xs font-semibold uppercase tracking-wider text-emerald-400">
          <div className="flex items-center gap-1.5">
            <TerminalIcon className="h-4 w-4" aria-hidden="true" />
            SysWatch Terminal
          </div>
          {opencodeActive && (
            <span className="inline-flex items-center gap-1.5 rounded-full bg-emerald-500/10 border border-emerald-500/30 px-2.5 py-0.5 text-[11px] font-mono normal-case text-emerald-300">
              <Activity className="h-3 w-3 text-emerald-400 animate-pulse" />
              OpenCode: Active
            </span>
          )}
          {running && (
            <span className="inline-flex items-center gap-1.5 rounded-full bg-amber-500/10 border border-amber-500/30 px-2 py-0.5 text-[11px] font-mono normal-case text-amber-300">
              <Loader2 className="h-3 w-3 animate-spin" />
              Running: <span className="font-bold">{activeCommand}</span>
            </span>
          )}
        </div>
        <div className="flex items-center gap-2">
          {running && (
            <button
              type="button"
              onClick={handleInterrupt}
              title="Interrupt running process (Ctrl+C)"
              className="inline-flex items-center gap-1 rounded bg-rose-500/20 px-2 py-1 text-xs font-medium text-rose-300 hover:bg-rose-500/30 transition"
            >
              <Square className="h-3 w-3 fill-current" />
              Interrupt
            </button>
          )}
          <button
            type="button"
            onClick={() => setHistory([])}
            title="Clear terminal history"
            className="rounded p-1 text-zinc-400 hover:bg-zinc-800 hover:text-zinc-200 transition"
          >
            <Trash2 className="h-4 w-4" />
          </button>
          <button
            type="button"
            onClick={onClose}
            title="Close terminal (Esc)"
            className="rounded p-1 text-zinc-400 hover:bg-zinc-800 hover:text-zinc-200 transition"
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

      <form onSubmit={(e) => void handleRun(e)} className="flex items-center border-t border-zinc-800 bg-zinc-900 px-4 py-2">
        <span className="font-mono text-xs font-bold text-emerald-400 mr-2">$</span>
        <input
          ref={inputRef}
          type="text"
          value={input}
          onChange={(e) => setInput(e.target.value)}
          onKeyDown={handleKeyDown}
          placeholder="Enter shell command (e.g. opencode, uname -a, ip a)..."
          disabled={running}
          className="flex-1 bg-transparent font-mono text-xs text-zinc-100 placeholder-zinc-600 focus:outline-none"
        />
        <button
          type="submit"
          disabled={running || !input.trim()}
          className="ml-2 inline-flex items-center gap-1 rounded bg-emerald-500/20 px-3 py-1 font-mono text-xs font-medium text-emerald-300 hover:bg-emerald-500/30 disabled:opacity-50 transition"
        >
          {running ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Send className="h-3.5 w-3.5" />}
          Run
        </button>
      </form>
    </div>
  );
}
