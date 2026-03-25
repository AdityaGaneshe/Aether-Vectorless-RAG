import { Canvas, useFrame } from '@react-three/fiber'
import { OrbitControls, Stars, Line } from '@react-three/drei'
import { useRef, useMemo, useEffect, useState, memo } from 'react'
import * as THREE from 'three'

const MAX_NODES = 100
const GR = (1 + Math.sqrt(5)) / 2

function getPos(i, total, r = 3.8) {
  const n = Math.max(total, 1)
  const phi = Math.acos(1 - (2 * i + 1) / n)
  const theta = 2 * Math.PI * i / GR
  return [
    r * Math.sin(phi) * Math.cos(theta),
    r * Math.sin(phi) * Math.sin(theta),
    r * Math.cos(phi),
  ]
}

const STATE_CFG = {
  idle:    { r: 0.05, c: '#0d1f3c', e: '#000000', ei: 0,   o: 0.25 },
  scan:    { r: 0.13, c: '#22d3ee', e: '#06b6d4', ei: 3.5, o: 1    },
  seed:    { r: 0.18, c: '#93c5fd', e: '#3b82f6', ei: 2.5, o: 1    },
  visited: { r: 0.11, c: '#c4b5fd', e: '#7c3aed', ei: 1.5, o: 1    },
  active:  { r: 0.24, c: '#fde68a', e: '#f59e0b', ei: 5,   o: 1    },
}

const GNode = memo(function GNode({ position, state }) {
  const ref = useRef()
  const cfg = STATE_CFG[state] || STATE_CFG.idle

  useFrame(({ clock }) => {
    if (!ref.current) return
    const t = clock.getElapsedTime()
    ref.current.scale.setScalar(
      state === 'active'  ? 1 + Math.sin(t * 10) * 0.4
      : state === 'scan'  ? 1 + Math.sin(t * 8 + position[0]) * 0.28
      : state === 'seed'  ? 1 + Math.sin(t * 3.5) * 0.12
      : 1
    )
  })

  return (
    <mesh ref={ref} position={position}>
      <sphereGeometry args={[cfg.r, 14, 14]} />
      <meshStandardMaterial
        color={cfg.c} emissive={cfg.e} emissiveIntensity={cfg.ei}
        transparent opacity={cfg.o}
      />
    </mesh>
  )
})

function GEdge({ start, end, active }) {
  return (
    <Line
      points={[start, end]}
      color={active ? '#8b5cf6' : '#1a3660'}
      lineWidth={active ? 1.5 : 0.4}
      transparent
      opacity={active ? 0.85 : 0.07}
    />
  )
}

function SceneContent({ nodes, edges, nodeStates, activeEdgeSet, phase }) {
  return (
    <>
      <ambientLight intensity={0.15} />
      <pointLight position={[8, 6, 8]} intensity={2.5} color="#60a5fa" />
      <pointLight position={[-6, -5, -6]} intensity={1.5} color="#7c3aed" />
      <Stars radius={30} depth={15} count={3000} factor={2} />
      {nodes.map(n => (
        <GNode key={n.id} position={n.pos} state={nodeStates[n.id] || 'idle'} />
      ))}
      {edges.map((e, i) => (
        <GEdge key={i} start={e.s} end={e.t} active={activeEdgeSet.has(e.key)} />
      ))}
      <OrbitControls
        enablePan={false}
        autoRotate
        autoRotateSpeed={phase === 'loading' ? 2 : 0.4}
        maxDistance={14}
        minDistance={5}
      />
    </>
  )
}

export default function GraphViz3D({ graphData, traversal, phase }) {
  const [nodeStates, setNodeStates] = useState({})
  const [activeEdgeSet, setActiveEdgeSet] = useState(new Set())

  const nodes = useMemo(() => {
    const all = (graphData?.nodes || []).slice(0, MAX_NODES)
    return all.map((n, i) => ({ ...n, pos: getPos(i, all.length) }))
  }, [graphData])

  const nodeIdx = useMemo(() => {
    const m = {}
    nodes.forEach((n, i) => { m[n.id] = i })
    return m
  }, [nodes])

  const edges = useMemo(() =>
    (graphData?.edges || []).slice(0, 300)
      .filter(e => nodeIdx[e.source] !== undefined && nodeIdx[e.target] !== undefined)
      .map(e => ({
        key: `${e.source}||${e.target}`,
        s: nodes[nodeIdx[e.source]].pos,
        t: nodes[nodeIdx[e.target]].pos,
      })),
    [graphData, nodes, nodeIdx])

  // Scanning animation during loading
  useEffect(() => {
    if (phase !== 'loading' || !nodes.length) return
    setNodeStates({})
    setActiveEdgeSet(new Set())
    let cursor = 0
    const id = setInterval(() => {
      const wave = {}
      for (let j = cursor; j < cursor + 8 && j < nodes.length; j++) {
        wave[nodes[j].id] = 'scan'
      }
      setNodeStates(wave)
      cursor = (cursor + 4) % nodes.length
    }, 130)
    return () => clearInterval(id)
  }, [phase, nodes])

  // Replay traversal when done
  useEffect(() => {
    if (phase !== 'done' || !traversal) return
    const chain = traversal.reasoning_chain || []
    if (!chain.length) return
    setNodeStates({})
    setActiveEdgeSet(new Set())

    chain.forEach((step, i) => {
      setTimeout(() => {
        setNodeStates(prev => {
          const n = { ...prev }
          Object.keys(n).forEach(k => { if (n[k] === 'active') n[k] = 'visited' })
          n[step.node] = step.hop === 0 ? 'seed' : 'active'
          return n
        })
        if (i < chain.length - 1) {
          setActiveEdgeSet(prev => new Set([...prev, `${step.node}||${chain[i + 1].node}`]))
        }
      }, i * 480)
    })

    setTimeout(() => {
      setNodeStates(prev => {
        const n = { ...prev }
        Object.keys(n).forEach(k => { if (n[k] === 'active') n[k] = 'visited' })
        return n
      })
    }, chain.length * 480 + 500)
  }, [traversal, phase])

  useEffect(() => {
    if (phase === 'idle') { setNodeStates({}); setActiveEdgeSet(new Set()) }
  }, [phase])

  return (
    <Canvas camera={{ position: [0, 0, 10], fov: 55 }} style={{ background: 'transparent' }}>
      <SceneContent
        nodes={nodes}
        edges={edges}
        nodeStates={nodeStates}
        activeEdgeSet={activeEdgeSet}
        phase={phase}
      />
    </Canvas>
  )
}
