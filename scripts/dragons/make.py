import importlib
import os
import sys

sys.dont_write_bytecode = True
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))

from kit import finished

name, folder = sys.argv[sys.argv.index('--') + 1:][:2]
os.makedirs(folder, exist_ok=True)
print(finished(importlib.import_module(name).build(), name, folder), flush=True)
