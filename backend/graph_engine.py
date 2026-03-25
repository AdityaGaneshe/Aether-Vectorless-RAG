import networkx as nx
import json
from pathlib import Path
from concept_extractor import extract_concepts

class KnowledgeGraph:
    def __init__(self):
        self.graph = nx.DiGraph()
        self.node_sources = {}   # node_id -> list of document names
    
    def ingest_document(self, text: str, doc_name: str):
        """Parse a document and add its concepts to the graph."""
        result = extract_concepts(text)
        
        for node_id, node_data in result["nodes"].items():
            if self.graph.has_node(node_id):
                self.graph.nodes[node_id]["freq"] += 1
            else:
                self.graph.add_node(node_id, **node_data)
            
            if node_id not in self.node_sources:
                self.node_sources[node_id] = []
            if doc_name not in self.node_sources[node_id]:
                self.node_sources[node_id].append(doc_name)
        
        for edge in result["edges"]:
            self.graph.add_edge(
                edge["source"], edge["target"],
                relation=edge["relation"],
                sentence=edge["sentence"],
                doc=doc_name
            )
        
        print(f"Ingested '{doc_name}': {len(result['nodes'])} nodes, {len(result['edges'])} edges")
    
    def get_stats(self):
        return {
            "nodes": self.graph.number_of_nodes(),
            "edges": self.graph.number_of_edges(),
            "docs": list(set(s for sources in self.node_sources.values() for s in sources))
        }
    
    def to_json(self):
        return {
            "nodes": [{"id": n, **self.graph.nodes[n]} for n in self.graph.nodes],
            "edges": [{"source": u, "target": v, **self.graph.edges[u,v]} 
                      for u,v in self.graph.edges]
        }
