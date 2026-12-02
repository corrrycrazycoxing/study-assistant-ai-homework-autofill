import importlib.util, unittest, tempfile, zipfile
from pathlib import Path
spec=importlib.util.spec_from_file_location('course_demo',Path(__file__).resolve().parents[1]/'scripts/course-demo.py');demo=importlib.util.module_from_spec(spec);spec.loader.exec_module(demo)
class ServerTests(unittest.TestCase):
 def test_local_and_content_policy(self):
  self.assertIn("connect-src 'none'",demo.CSP);self.assertIn("frame-src 'self'",demo.CSP);self.assertIn("form-action 'none'",demo.CSP)
  self.assertIsNotNone(demo.resource('/'))
  for path in ['/../manifest.json','/docs/../manifest.json','/docs/../background/background.js','/docs/%2e%2e/background/background.js','/docs/canvas-readings-live.html','/docs/canvas-readings-live.js','/does-not-exist']:
   self.assertIsNone(demo.resource(path),path)
 def test_driver_and_nested_adapter(self):
  data,_=demo.resource('/docs/canvas-demo.html?demoCase=x&demoToken=t');self.assertIn(b'frame-driver.js',data)
  plain,_=demo.resource('/docs/canvas-demo.html');self.assertNotIn(b'frame-driver.js',plain)
  script,_=demo.resource('/docs/mcgraw-map-test-adapter.js');self.assertNotIn(b"if(window.top===window&&location.pathname.endsWith('/mcgraw-map-demo.html'))",script)
 def test_bundle(self):
  with tempfile.TemporaryDirectory() as directory:
   destination=demo.bundle(Path(directory)/'demo.zip')
   with zipfile.ZipFile(destination) as archive:
    files=archive.namelist();self.assertIn('Start demo.command',files);self.assertIn('docs/course-run-demo/index.html',files);self.assertIn('content-scripts/pearson.js',files)
    self.assertFalse(any('.git/' in f or f.endswith('manifest.json') or 'readings-live' in f for f in files))
    self.assertTrue(archive.getinfo('Start demo.command').external_attr>>16&0o100)
if __name__=='__main__':unittest.main()
