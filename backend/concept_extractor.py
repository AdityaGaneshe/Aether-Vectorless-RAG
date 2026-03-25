import spacy
import re
from typing import List, Dict, Tuple

nlp = spacy.load("en_core_web_sm")

def extract_concepts(text: str) -> Dict:
    """
    Extract named entities and relationships from raw text.
    Returns nodes (concepts) and edges (relationships).
    """
    doc = nlp(text[:50000])  # spaCy has a token limit
    
    nodes = {}
    edges = []
    
    # Extract named entities as nodes
    for ent in doc.ents:
        node_id = ent.text.lower().replace(" ", "_")
        nodes[node_id] = {
            "id": node_id,
            "label": ent.text,
            "type": ent.label_,   # PERSON, ORG, LAW, DATE, etc.
            "freq": nodes.get(node_id, {}).get("freq", 0) + 1
        }
    
    # Extract subject-verb-object triples as edges
    for sent in doc.sents:
        for token in sent:
            if token.dep_ == "ROOT" and token.pos_ == "VERB":
                subjects = [w for w in token.lefts if w.dep_ in ("nsubj","nsubjpass")]
                objects  = [w for w in token.rights if w.dep_ in ("dobj","pobj","attr")]
                for subj in subjects:
                    for obj in objects:
                        s_id = subj.text.lower().replace(" ","_")
                        o_id = obj.text.lower().replace(" ","_")
                        if s_id in nodes and o_id in nodes:
                            edges.append({
                                "source": s_id,
                                "target": o_id,
                                "relation": token.lemma_,
                                "sentence": sent.text.strip()
                            })
    
    return {"nodes": nodes, "edges": edges}
