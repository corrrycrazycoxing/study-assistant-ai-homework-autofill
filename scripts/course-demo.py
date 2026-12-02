#!/usr/bin/env python3
"""Serve the local course rehearsal. No proxies, live sites, or extension API."""
from http.server import ThreadingHTTPServer, BaseHTTPRequestHandler
from pathlib import Path
from urllib.parse import urlsplit, parse_qs, unquote
import argparse, mimetypes, json, re, zipfile
ROOT=Path(__file__).resolve().parents[1]
CSP="default-src 'self' data: blob:; script-src 'self' 'unsafe-inline'; style-src 'self' 'unsafe-inline'; img-src 'self' data: blob:; font-src 'self' data:; connect-src 'none'; frame-src 'self'; object-src 'none'; base-uri 'self'; form-action 'none'"
ALLOWED=('docs/','shared/','content-scripts/','tests/fixtures/')
DENIED=('canvas-readings-live.html','canvas-readings-live.js')
def resource(raw):
    path=unquote(urlsplit(raw).path).lstrip('/') or 'docs/course-run-demo/index.html'
    target=(ROOT/path).resolve()
    if not target.is_relative_to(ROOT) or not target.relative_to(ROOT).as_posix().startswith(ALLOWED) or target.name in DENIED or target.suffix not in ('.html','.js','.css','.svg','.png','.jpg','.json','.woff2') or not target.is_file():return None
    data=target.read_bytes();query=parse_qs(urlsplit(raw).query)
    if target.name=='mcgraw-map-test-adapter.js':
        # Same generated production body, with its top-frame-only demo gate
        # adapted to the rehearsal's nested, isolated fixture stage.
        data=data.replace(b"if(window.top===window&&location.pathname.endsWith('/mcgraw-map-demo.html'))",b"if(location.pathname.endsWith('/mcgraw-map-demo.html'))")
    if target.suffix=='.html' and ('demoCase' in query or 'demoGallery' in query):
        html=data.decode('utf-8')
        # Missing in the older SmartBook demo; production's response parser is required.
        if target.name=='mcgraw-demo.html' and 'shared/security.js' not in html:
            html=html.replace('<script src="mcgraw-demo.js">','<script src="../shared/security.js"></script><script src="mcgraw-demo.js">')
        html+='\n<script src="/docs/course-run-demo/frame-driver.js"></script>'
        data=html.encode('utf-8')
    return data,mimetypes.guess_type(target.name)[0] or 'application/octet-stream'
class Handler(BaseHTTPRequestHandler):
    def do_GET(self):
        parsed=urlsplit(self.path)
        if parsed.path in ('/','/docs/course-run-demo/'):
            self.send_response(302);self.send_header('Location','/docs/course-run-demo/index.html'+('?' + parsed.query if parsed.query else ''));self.end_headers();return
        found=resource(self.path)
        if not found:self.send_error(404,'Only bundled rehearsal resources are available');return
        data,mime=found;self.send_response(200);self.send_header('Content-Type',mime+'; charset=utf-8' if mime.startswith(('text/','application/javascript','application/json')) else mime)
        self.send_header('Content-Length',str(len(data)));self.send_header('Content-Security-Policy',CSP);self.send_header('Cache-Control','no-store');self.send_header('X-Content-Type-Options','nosniff');self.send_header('Referrer-Policy','no-referrer');self.end_headers();self.wfile.write(data)
    def log_message(self,*_):pass

def bundle(destination):
    target=Path(destination);target.parent.mkdir(parents=True,exist_ok=True)
    with zipfile.ZipFile(target,'w',zipfile.ZIP_DEFLATED) as archive:
        for folder in ALLOWED:
            for p in (ROOT/folder).rglob('*'):
                if p.is_file() and p.suffix in ('.html','.js','.css','.svg','.png','.jpg','.json','.woff2') and p.name not in DENIED:archive.write(p,p.relative_to(ROOT))
        archive.write(Path(__file__),'scripts/course-demo.py')
        info=zipfile.ZipInfo('Start demo.command');info.external_attr=0o100755<<16
        archive.writestr(info,'#!/bin/zsh\ncd -- "${0:A:h}"\npython3 scripts/course-demo.py --open\n')
        archive.writestr('READ ME.txt','Study Assistant local course rehearsal\n\nDouble-click Start demo.command on macOS, or run:\npython3 scripts/course-demo.py --open\n\nRequires Python 3.10+. The server binds only 127.0.0.1. No live coursework, chatbot, sign-in, or extension API is used. Navigation is simulated. Adapter fixtures use deterministic synthetic responses. A passing fixture is not proof of a live publisher connection. Stop the server with Ctrl+C.\n')
    return target
if __name__=='__main__':
    parser=argparse.ArgumentParser();parser.add_argument('--port',type=int,default=0);parser.add_argument('--open',action='store_true');parser.add_argument('--bundle');args=parser.parse_args()
    if args.bundle:print(bundle(args.bundle));raise SystemExit
    server=ThreadingHTTPServer(('127.0.0.1',args.port),Handler);url=f'http://127.0.0.1:{server.server_port}/'
    print(f'Local course rehearsal: {url}',flush=True);print('Synthetic data only. External connections and form submissions are blocked. Ctrl+C stops the server.',flush=True)
    if args.open:
        import webbrowser
        webbrowser.open(url)
    try:server.serve_forever()
    except KeyboardInterrupt:pass
    finally:server.server_close()
