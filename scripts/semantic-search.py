import json
import os
import sys
from pathlib import Path
import numpy as np
from safetensors.numpy import load_file
from tokenizers import Tokenizer

folder = Path(os.environ.get('VAULT_EMBEDDING_DIR', Path.home()/'.cache/design-vault/potion-base-2M'))
tokenizer = Tokenizer.from_file(str(folder/'tokenizer.json'))
matrix = load_file(str(folder/'model.safetensors'))['embeddings']
def vector(text):
    ids = tokenizer.encode(text, add_special_tokens=False).ids
    if not ids:
        return np.zeros(matrix.shape[1])
    v = matrix[ids].mean(axis=0)
    return v/max(np.linalg.norm(v),1e-9)

request = json.loads(sys.stdin.buffer.read())
q = vector(request['query'])
print(json.dumps([float(vector(text) @ q) for text in request['documents']]))

