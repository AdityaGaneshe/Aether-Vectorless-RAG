import networkx as nx
from typing import List, Dict, Optional

def extract_query_concepts(query: str, graph: nx.DiGraph) -> List[str]:
    """Find which graph nodes best match the query words."""
    query_words = set(query.lower().split())
    matched = []
    for node in graph.nodes:
        node_label = graph.nodes[node].get("label","").lower()
        if any(w in node_label or node_label in w for w in query_words if len(w) > 3):
            matched.append(node)
    return matched[:5]  # top 5 seed nodes

def multi_hop_traverse(graph: nx.DiGraph, seed_nodes: List[str], max_hops: int = 3) -> Dict:
    """
    Core vectorless reasoning: BFS from seed nodes, collect reasoning chain.
    Returns the path taken and the evidence found.
    """
    visited = set()
    reasoning_chain = []
    evidence = []
    
    frontier = [(node, 0, [node]) for node in seed_nodes if graph.has_node(node)]
    
    while frontier:
        current, depth, path = frontier.pop(0)
        
        if current in visited or depth > max_hops:
            continue
        visited.add(current)
        
        node_data = graph.nodes[current]
        reasoning_chain.append({
            "hop": depth,
            "node": current,
            "label": node_data.get("label", current),
            "type": node_data.get("type", "unknown"),
            "path": " → ".join(path)
        })
        
        # Collect evidence from edges
        for neighbor in graph.neighbors(current):
            edge = graph.edges[current, neighbor]
            evidence.append({
                "from": node_data.get("label", current),
                "relation": edge.get("relation","relates to"),
                "to": graph.nodes[neighbor].get("label", neighbor),
                "sentence": edge.get("sentence",""),
                "doc": edge.get("doc","unknown")
            })
            if neighbor not in visited:
                frontier.append((neighbor, depth + 1, path + [neighbor]))
    
    return {
        "reasoning_chain": reasoning_chain,
        "evidence": evidence[:20],  # cap at 20 pieces
        "nodes_visited": len(visited),
        "hops": max_hops
    }

def build_context_from_traversal(traversal_result: Dict) -> str:
    """Convert traversal output into a text context block for the LLM."""
    lines = ["REASONING CHAIN:"]
    for step in traversal_result["reasoning_chain"]:
        lines.append(f"  Hop {step['hop']}: [{step['type']}] {step['label']}")
    
    lines.append("\nEVIDENCE COLLECTED:")
    seen = set()
    for ev in traversal_result["evidence"]:
        if ev["sentence"] and ev["sentence"] not in seen:
            seen.add(ev["sentence"])
            lines.append(f"  [{ev['doc']}] {ev['sentence']}")
    
    return "\n".join(lines)
