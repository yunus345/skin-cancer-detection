"""Sunucuyu başlatır: python -m server [--host 127.0.0.1] [--port 8000]

workers=1 bilinçli: her uvicorn işçisi ayrı bir süreçtir ve iki modeli (~1 GB) kendi belleğine yükler. 8 GB RAM'li
makinede birkaç işçi belleği doldurur; ayrıca model çağrıları zaten kilitle sıraya giriyor, paralel işçi CPU'da hız
kazandırmaz. Ölçeklemek gerekirse işçi değil, ayrı makine/konteyner eklenir.
"""
import argparse
import logging

import uvicorn


def main():
    parser = argparse.ArgumentParser(description='Derma Analiz API sunucusu')
    parser.add_argument('--host', default='127.0.0.1', help='0.0.0.0 yalnızca Docker / paylaşım için')
    parser.add_argument('--port', type=int, default=8000)
    args = parser.parse_args()
    logging.basicConfig(level=logging.INFO, format='%(asctime)s %(levelname)s %(name)s: %(message)s')
    uvicorn.run('server.main:app', host=args.host, port=args.port, workers=1)


if __name__ == '__main__':
    main()
