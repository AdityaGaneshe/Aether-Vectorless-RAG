import { useState, useRef, useEffect, Suspense } from "react"
import axios from "axios"
import { Send, Upload, Brain, FileText, Zap, ChevronRight } from "lucide-react"
import GraphViz3D from "./GraphViz3D"

const API = "http://localhost:8000"

const STEPS = [
  { id: 1, label: "Parsing query concepts" },
  { id: 2, label: "Traversing knowledge graph" },
  { id: 3, label: "Building context" },
  { id: 4, label: "Generating answer" },
]

export default function App() {
  const [messages, setMessages] = useState([])
  const [input, setInput] = useState("")
  const [loading, setLoading] = useState(false)
  const [docs, setDocs] = useState([])
  const [stats, setStats] = useState({ nodes: 0, edges: 0 })
  const [mode, setMode] = useState("factual")
  const [activeTrace, setActiveTrace] = useState(null)
  const [graphData, setGraphData] = useState(null)
  const [phase, setPhase] = useState("idle") // idle | loading | done
  const [stepStates, setStepStates] = useState({})   // { 1: 'active'|'done'|'waiting' }
  const chatRef = useRef(null)
  const fileRef = useRef(null)
  const stepTimers = useRef([])

  const fetchGraph = () =>
    axios.get(`${API}/graph`).then(r => setGraphData(r.data)).catch(() => {})

  useEffect(() => {
    axios.get(`${API}/stats`).then(r => setStats(r.data)).catch(() => {})
    fetchGraph()
  }, [])

  useEffect(() => {
    chatRef.current?.scrollTo(0, chatRef.current.scrollHeight)
  }, [messages])

  async function handleUpload(e) {
    const file = e.target.files[0]
    if (!file) return
    const form = new FormData()
    form.append("file", file)
    const res = await axios.post(`${API}/upload`, form)
    setStats(res.data.stats)
    setDocs(d => [...d, { name: file.name }])
    fetchGraph()
  }

  async function clearData() {
    await axios.delete(`${API}/reset`)
    setDocs([])
    setStats({ nodes: 0, edges: 0 })
    setMessages([])
    setActiveTrace(null)
    setGraphData(null)
    setPhase("idle")
    setStepStates({})
  }

  function runSteps() {
    stepTimers.current.forEach(clearTimeout)
    stepTimers.current = []
    setStepStates({ 1: "active" })
    const delays = [300, 900, 1400]
    delays.forEach((d, i) => {
      const t = setTimeout(() => {
        setStepStates(prev => ({ ...prev, [i + 1]: "done", [i + 2]: "active" }))
      }, d)
      stepTimers.current.push(t)
    })
  }

  async function send() {
    if (!input.trim() || loading) return
    const q = input.trim()
    setInput("")
    setMessages(m => [...m, { role: "user", text: q }])
    setLoading(true)
    setPhase("loading")
    setActiveTrace(null)
    runSteps()

    try {
      const res = await axios.post(`${API}/query`, { query: q, mode })
      const msg = {
        role: "ai",
        text: res.data.answer,
        traversal: res.data.traversal,
        latency: res.data.latency_ms,
        seeds: res.data.seeds,
      }
      setMessages(m => [...m, msg])
      setActiveTrace(res.data.traversal)
      setPhase("done")
      setStepStates({ 1: "done", 2: "done", 3: "done", 4: "done" })
    } catch (err) {
      const errMsg = err.response?.data?.detail || err.message || "Unknown error"
      setMessages(m => [...m, { role: "ai", text: `Error: ${errMsg}\n\n(Is Ollama running with the correct model?)` }])
      setPhase("idle")
      setStepStates({})
    }
    setLoading(false)
  }

  const MODES = ["factual", "analytical", "comparative", "synthesis"]
  const stepColor = s => s === "done" ? "#22c55e" : s === "active" ? "#60a5fa" : "#334155"
  const stepIcon  = s => s === "done" ? "✓" : s === "active" ? "◉" : "○"

  return (
    <div style={{ display: "grid", gridTemplateColumns: "260px 1fr 340px", height: "100vh", background: "#f9f8f6", fontFamily: "system-ui, sans-serif" }}>

      {/* LEFT SIDEBAR */}
      <div style={{ background: "#fff", borderRight: "1px solid #e5e3de", display: "flex", flexDirection: "column", overflow: "hidden" }}>
        <div style={{ padding: "20px 16px 16px", borderBottom: "1px solid #e5e3de" }}>
          <div style={{ fontSize: 20, fontWeight: 700, color: "#1a1a1a", letterSpacing: "-0.5px" }}>Nexus</div>
          <div style={{ fontSize: 11, color: "#888", marginTop: 2, letterSpacing: "0.5px" }}>VECTORLESS REASONING RAG</div>
        </div>

        <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 8, padding: "12px 16px", borderBottom: "1px solid #e5e3de" }}>
          {[["Nodes", stats.nodes], ["Edges", stats.edges]].map(([l, v]) => (
            <div key={l} style={{ background: "#f5f4f1", borderRadius: 8, padding: "10px 12px" }}>
              <div style={{ fontSize: 20, fontWeight: 700, color: "#1a1a1a" }}>{v}</div>
              <div style={{ fontSize: 11, color: "#999", marginTop: 2 }}>{l}</div>
            </div>
          ))}
        </div>

        <div style={{ padding: "12px 16px", borderBottom: "1px solid #e5e3de", display: "flex", flexDirection: "column", gap: 8 }}>
          <button onClick={() => fileRef.current.click()}
            style={{ width: "100%", padding: "10px", border: "1.5px dashed #d0cec9", borderRadius: 8, background: "transparent", cursor: "pointer", color: "#666", fontSize: 13, display: "flex", alignItems: "center", justifyContent: "center", gap: 8 }}>
            <Upload size={14} /> Upload document
          </button>
          <button onClick={clearData}
            style={{ width: "100%", padding: "8px", border: "1px solid #ffd0d0", borderRadius: 8, background: "transparent", cursor: "pointer", color: "#c0392b", fontSize: 12, display: "flex", alignItems: "center", justifyContent: "center", gap: 6 }}>
            🗑 Clear all data
          </button>
          <input ref={fileRef} type="file" accept=".pdf,.txt,.md,.docx,.json" style={{ display: "none" }} onChange={handleUpload} />
        </div>

        <div style={{ flex: 1, overflowY: "auto", padding: "8px 8px" }}>
          {docs.length === 0 && <div style={{ padding: "16px", fontSize: 12, color: "#bbb", textAlign: "center" }}>No documents yet</div>}
          {docs.map((d, i) => (
            <div key={i} style={{ display: "flex", alignItems: "center", gap: 10, padding: "10px 8px", borderRadius: 8 }}
              onMouseEnter={e => e.currentTarget.style.background = "#f5f4f1"}
              onMouseLeave={e => e.currentTarget.style.background = "transparent"}>
              <FileText size={14} color="#999" />
              <div style={{ flex: 1, minWidth: 0 }}>
                <div style={{ fontSize: 12, fontWeight: 500, color: "#333", overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>{d.name}</div>
                <div style={{ fontSize: 10, color: "#aaa", marginTop: 1 }}>indexed</div>
              </div>
            </div>
          ))}
        </div>
      </div>

      {/* CENTER: CHAT */}
      <div style={{ display: "flex", flexDirection: "column", overflow: "hidden" }}>
        <div style={{ display: "flex", gap: 6, padding: "12px 20px", borderBottom: "1px solid #e5e3de", background: "#fff" }}>
          {MODES.map(m => (
            <button key={m} onClick={() => setMode(m)}
              style={{ padding: "5px 14px", borderRadius: 20, border: "1px solid", borderColor: mode === m ? "#1a1a1a" : "#e0ddd8", background: mode === m ? "#1a1a1a" : "transparent", color: mode === m ? "#fff" : "#666", fontSize: 12, cursor: "pointer", fontWeight: mode === m ? 600 : 400, transition: "all 0.15s" }}>
              {m}
            </button>
          ))}
        </div>

        <div ref={chatRef} style={{ flex: 1, overflowY: "auto", padding: "24px 20px", display: "flex", flexDirection: "column", gap: 20 }}>
          {messages.length === 0 && (
            <div style={{ display: "flex", flexDirection: "column", alignItems: "center", justifyContent: "center", height: "100%", gap: 12, color: "#ccc" }}>
              <Brain size={40} strokeWidth={1} />
              <div style={{ fontSize: 15, color: "#999" }}>Upload documents, then ask anything</div>
              {["What are the main themes in my documents?", "Summarize the key findings across all files", "What contradictions exist between documents?"].map(s => (
                <div key={s} onClick={() => setInput(s)}
                  style={{ padding: "10px 16px", border: "1px solid #e5e3de", borderRadius: 8, fontSize: 13, color: "#555", cursor: "pointer", display: "flex", alignItems: "center", gap: 8, maxWidth: 400, width: "100%" }}
                  onMouseEnter={e => e.currentTarget.style.background = "#f9f8f6"}
                  onMouseLeave={e => e.currentTarget.style.background = "transparent"}>
                  <ChevronRight size={12} color="#bbb" /> {s}
                </div>
              ))}
            </div>
          )}

          {messages.map((msg, i) => (
            <div key={i} style={{ display: "flex", gap: 12, flexDirection: msg.role === "user" ? "row-reverse" : "row", alignItems: "flex-start" }}>
              <div style={{ width: 32, height: 32, borderRadius: 8, background: msg.role === "user" ? "#1a1a1a" : "#f0ede8", display: "flex", alignItems: "center", justifyContent: "center", flexShrink: 0 }}>
                {msg.role === "user" ? <span style={{ color: "#fff", fontSize: 13 }}>U</span> : <Brain size={14} color="#666" />}
              </div>
              <div style={{ maxWidth: "72%" }}>
                <div style={{ background: msg.role === "user" ? "#1a1a1a" : "#fff", color: msg.role === "user" ? "#fff" : "#1a1a1a", padding: "12px 16px", borderRadius: 12, fontSize: 14, lineHeight: 1.65, border: msg.role === "ai" ? "1px solid #e5e3de" : "none", whiteSpace: "pre-wrap" }}>
                  {msg.text}
                </div>
                {msg.latency && (
                  <div style={{ display: "flex", gap: 10, marginTop: 6, fontSize: 11, color: "#bbb" }}>
                    <span><Zap size={10} style={{ display: "inline" }} /> {msg.latency}ms</span>
                    <span>{msg.traversal?.nodes_visited} nodes</span>
                    <span>{msg.traversal?.hops} hops</span>
                  </div>
                )}
              </div>
            </div>
          ))}

          {loading && (
            <div style={{ display: "flex", gap: 12, alignItems: "flex-start" }}>
              <div style={{ width: 32, height: 32, borderRadius: 8, background: "#f0ede8", display: "flex", alignItems: "center", justifyContent: "center" }}>
                <Brain size={14} color="#666" />
              </div>
              <div style={{ padding: "12px 16px", background: "#fff", border: "1px solid #e5e3de", borderRadius: 12, fontSize: 14, color: "#999" }}>
                Traversing knowledge graph...
              </div>
            </div>
          )}
        </div>

        <div style={{ padding: "16px 20px", borderTop: "1px solid #e5e3de", background: "#fff" }}>
          <div style={{ display: "flex", gap: 10, background: "#f9f8f6", border: "1px solid #e5e3de", borderRadius: 12, padding: "8px 8px 8px 16px", alignItems: "flex-end" }}>
            <textarea value={input} onChange={e => setInput(e.target.value)}
              onKeyDown={e => { if (e.key === "Enter" && !e.shiftKey) { e.preventDefault(); send() } }}
              placeholder="Ask about your documents..."
              style={{ flex: 1, background: "transparent", border: "none", outline: "none", resize: "none", fontSize: 14, color: "#1a1a1a", minHeight: 24, maxHeight: 120, fontFamily: "inherit", lineHeight: 1.5 }}
              rows={1} />
            <button onClick={send}
              style={{ width: 36, height: 36, borderRadius: 8, background: "#1a1a1a", border: "none", cursor: "pointer", display: "flex", alignItems: "center", justifyContent: "center", flexShrink: 0 }}>
              <Send size={15} color="#fff" />
            </button>
          </div>
        </div>
      </div>

      {/* RIGHT: 3D KNOWLEDGE GRAPH */}
      <div style={{ background: "#060d1a", borderLeft: "1px solid #1e3a5f", display: "flex", flexDirection: "column", overflow: "hidden" }}>

        {/* Header */}
        <div style={{ padding: "14px 16px 12px", borderBottom: "1px solid #1e3a5f", display: "flex", alignItems: "center", justifyContent: "space-between" }}>
          <div>
            <div style={{ fontSize: 12, fontWeight: 600, color: "#e2e8f0" }}>Knowledge Graph</div>
            <div style={{ fontSize: 10, color: "#475569", marginTop: 1 }}>Live 3D traversal</div>
          </div>
          <div style={{
            fontSize: 10, fontWeight: 600, padding: "3px 8px", borderRadius: 20,
            background: phase === "loading" ? "#164e63" : phase === "done" ? "#2e1065" : "#0f172a",
            color: phase === "loading" ? "#22d3ee" : phase === "done" ? "#a78bfa" : "#475569",
          }}>
            {phase === "loading" ? "⟳ Traversing" : phase === "done" ? "✓ Complete" : "● Idle"}
          </div>
        </div>

        {/* 3D Canvas */}
        <div style={{ flex: 1, position: "relative", minHeight: 0 }}>
          <Suspense fallback={<div style={{ color: "#475569", fontSize: 12, padding: 20 }}>Loading 3D...</div>}>
            <GraphViz3D graphData={graphData} traversal={activeTrace} phase={phase} />
          </Suspense>
        </div>

        {/* Pipeline Steps — colorful cards */}
        <div style={{ borderTop: "1px solid #1e3a5f", padding: "12px 12px 8px", overflowY: "auto", maxHeight: 260 }}>
          {[
            { id: 1, icon: "🔍", label: "Parsing Concepts",  desc: "Extracting key terms from your question",  accent: "#06b6d4" },
            { id: 2, icon: "🌐", label: "Graph Traversal",   desc: "Hopping through knowledge graph nodes",   accent: "#3b82f6" },
            { id: 3, icon: "📋", label: "Building Context",  desc: "Assembling evidence from traversal path", accent: "#8b5cf6" },
            { id: 4, icon: "🤖", label: "Generating Answer", desc: "Ollama reasoning over the evidence",       accent: "#f59e0b" },
          ].map((step, idx, arr) => {
            const s = stepStates[step.id] || "waiting"
            const isDone   = s === "done"
            const isActive = s === "active"
            const isWaiting = s === "waiting"
            return (
              <div key={step.id}>
                <div style={{
                  display: "flex", alignItems: "center", gap: 10,
                  padding: "8px 10px", borderRadius: 10, marginBottom: 2,
                  background: isActive ? `${step.accent}18` : isDone ? `${step.accent}0d` : "transparent",
                  border: `1px solid ${isActive ? step.accent : isDone ? `${step.accent}55` : "#1e3a5f"}`,
                  transition: "all 0.4s ease",
                  boxShadow: isActive ? `0 0 12px ${step.accent}44` : "none",
                  animation: isActive ? "stepGlow 1.5s ease-in-out infinite" : "none",
                }}>
                  <div style={{
                    fontSize: 18, lineHeight: 1,
                    filter: isWaiting ? "grayscale(1) opacity(0.3)" : "none",
                    transition: "filter 0.3s",
                  }}>{step.icon}</div>
                  <div style={{ flex: 1, minWidth: 0 }}>
                    <div style={{
                      fontSize: 11, fontWeight: 600,
                      color: isDone ? step.accent : isActive ? "#f1f5f9" : "#334155",
                      transition: "color 0.3s",
                    }}>{step.label}</div>
                    <div style={{
                      fontSize: 9, color: isWaiting ? "#1e3a5f" : "#64748b",
                      marginTop: 1, transition: "color 0.3s",
                    }}>{step.desc}</div>
                  </div>
                  <div style={{ fontSize: 13, flexShrink: 0 }}>
                    {isDone ? <span style={{ color: "#22c55e" }}>✓</span>
                    : isActive ? <span style={{ color: step.accent, animation: "spin 1s linear infinite", display: "inline-block" }}>◌</span>
                    : <span style={{ color: "#1e3a5f" }}>○</span>}
                  </div>
                </div>
                {idx < arr.length - 1 && (
                  <div style={{ display: "flex", justifyContent: "center", height: 10, marginBottom: 2 }}>
                    <div style={{
                      width: 2, background: isDone
                        ? `linear-gradient(to bottom, ${step.accent}, ${arr[idx+1].accent})`
                        : "#1e3a5f",
                      borderRadius: 1, opacity: isDone ? 0.7 : 0.3,
                      transition: "background 0.4s",
                    }} />
                  </div>
                )}
              </div>
            )
          })}
        </div>

        {/* Evidence chips (when done) */}
        {activeTrace?.evidence?.length > 0 && (
          <div style={{ borderTop: "1px solid #1e3a5f", padding: "10px 12px" }}>
            <div style={{ fontSize: 9, color: "#06b6d4", marginBottom: 8, letterSpacing: "1px", textTransform: "uppercase", fontWeight: 700 }}>⚡ Evidence Links</div>
            {activeTrace.evidence.slice(0, 3).map((ev, i) => (
              <div key={i} style={{ display: "flex", alignItems: "center", gap: 6, marginBottom: 6, flexWrap: "wrap" }}>
                <span style={{ padding: "2px 8px", background: "#1e3a5f", borderRadius: 20, fontSize: 9, color: "#93c5fd", fontWeight: 600 }}>{ev.from}</span>
                <span style={{ fontSize: 9, color: "#475569" }}>→</span>
                <span style={{ padding: "2px 8px", background: "#2e1065", borderRadius: 20, fontSize: 9, color: "#c4b5fd", fontWeight: 600 }}>{ev.to}</span>
              </div>
            ))}
          </div>
        )}
      </div>

      <style>{`
        @keyframes stepGlow {
          0%, 100% { box-shadow: 0 0 8px var(--accent, #3b82f6)44; }
          50% { box-shadow: 0 0 20px var(--accent, #3b82f6)88; }
        }
        @keyframes spin {
          from { transform: rotate(0deg); }
          to { transform: rotate(360deg); }
        }
      `}</style>
    </div>
  )
}
