"""Exercise normal UI and API entry points against a disposable copy of the vault."""
import json, os, shutil, socket, subprocess, sys, tempfile, time
from pathlib import Path
from PIL import Image, ImageChops
from playwright.sync_api import sync_playwright

root=Path(__file__).resolve().parents[1]
with tempfile.TemporaryDirectory(prefix='vault-v2-test-') as tmp:
    copy=Path(tmp)
    for name in ('scripts','public','ui-scout','design-vault-data'):
        shutil.copytree(root/name,copy/name)
    shutil.copy2(root/'server.js',copy)
    (copy/'ui-scout/preferences/feedback.jsonl').write_text('')
    (copy/'ui-scout/preferences/interpretations.json').write_text('{}')
    (copy/'design-vault-data/scheduler.json').write_text('{}')
    with socket.socket() as sock:
        sock.bind(('127.0.0.1',0))
        port=sock.getsockname()[1]
    env={**os.environ,'PORT':str(port),'VAULT_FEEDBACK_MODEL':'openai/gpt-5.6-sol' if '--model' in sys.argv else 'local'}
    if '--offline' in sys.argv:
        env['VAULT_FEEDBACK_MODEL']='openai/gpt-5.6-sol'
        env['VAULT_CODEX_COMMAND']=str(copy/'unavailable-model.exe')
    proc=subprocess.Popen(['node','server.js'],cwd=copy,env=env,stdout=subprocess.PIPE)
    try:
        assert proc.stdout.readline()
        with sync_playwright() as pw:
            browser=pw.chromium.launch(executable_path=r'C:\Program Files\BraveSoftware\Brave-Browser\Application\brave.exe',headless=True)
            page=browser.new_page()
            errors=[]
            page.on('pageerror',lambda error:errors.append(str(error)))
            base=f'http://127.0.0.1:{port}'
            page.goto(base)
            page.locator('.card').first.click()
            page.get_by_text('Select screenshot region',exact=True).click()
            for k,v in zip('xywh',(22,31,240,95)):
                page.locator(f'[data-coordinate={k}]').fill(str(v))
            page.locator('#characteristics').fill('compact toolbar')
            page.locator('#cropNote').fill('Useful grouping')
            page.get_by_text('Save region',exact=True).click()
            page.locator('img[src^="/component-media/"]').wait_for()
            client=page.request
            def get(url): return client.get(base+url).json()
            def post(url,data):
                r=client.post(base+url,data=data)
                assert r.ok,(r.status,r.text())
                return r.json()
            c=get('/api/agent-library')['components'][0]
            with Image.open(c['cropPath']) as crop, Image.open(c['screenshotPath']) as orig:
                assert crop.size==(240,95)
                assert ImageChops.difference(orig.crop((22,31,262,126)).convert('RGB'),crop.convert('RGB')).getbbox() is None
            did=c['designId']
            status=post('/api/design/'+did+'/status',{'status':'approved','text':'I love the layout but hate the colors'})
            eid=status['vault']['feedback'][0]['id']
            for attempt in range(1600):
                if eid in get('/api/interpretations'):break
                time.sleep(.1)
            interp=get('/api/interpretations')[eid]
            assert interp['method']==('model' if '--model' in sys.argv else 'deterministic') and {i['sentiment'] for i in interp['items']}=={-1,1}
            raw=(copy/'ui-scout/preferences/feedback.jsonl').read_bytes()
            post('/api/interpretations/'+eid,{'disabled':True})
            assert not any(x['dimension']=='palette' for x in get('/api/preferences')['learned'])
            post('/api/interpretations/'+eid,{'disabled':False})
            assert any(x['dimension']=='palette' and x['score']<0 for x in get('/api/preferences')['learned'])
            assert raw==(copy/'ui-scout/preferences/feedback.jsonl').read_bytes()
            project=post('/api/collections',{'name':'Developer dashboard'})['collection']['id']
            post('/api/projects/'+project,{'items':[did],'componentIds':[c['id']],'direction':'Compact workflow','constraints':'Use accessible contrast'})
            board=get('/api/agent-library')['projects'][0]
            assert board['references'][0]['id']==did and board['components'][0]['id']==c['id']
            brief=client.get(base+'/api/projects/'+project+'/brief').text()
            assert all(value in brief for value in [c['sourceUrl'],c['cropPath'],c['screenshotPath'],'Compact workflow','Use accessible contrast'])
            page.reload()
            page.get_by_role('button',name='Collections',exact=True).click()
            page.get_by_role('button',name='Edit moodboard').first.click()
            assert page.locator('#direction').input_value()=='Compact workflow'
            assert page.locator('input[name=boardComponent]:checked').count()==1
            page.locator('input[name=boardComponent]:checked').uncheck()
            page.get_by_text('Save moodboard',exact=True).click()
            page.locator('#modal').wait_for(state='detached')
            assert get('/api/agent-library')['projects'][0]['components']==[]
            for query in ('financial payments infrastructure','compact toolbar'):
                results=post('/api/search',{'query':query})
                assert results['mode']=='embedding' and results['results']
                if query=='compact toolbar':assert c['id'] in [x['id'] for x in results['results'][:4]]
                else:
                    titles={d['id']:d['title'] for d in get('/api/bootstrap')['designs']}
                    print('Financial search:',[titles.get(x['id'],'component') for x in results['results'][:3]])
                    assert any('Stripe' in titles.get(x['id'],'') or 'Ramp' in titles.get(x['id'],'') for x in results['results'][:3])
            source=board['references'][0].copy()
            source.update(id='different-id',sourceUrl='https://example.org/duplicate-test',reviewStatus='pending')
            file=copy/'duplicate.json'
            file.write_text(json.dumps(source))
            duplicate=subprocess.run(['node','scripts/ingest-discovery.js',str(file)],cwd=copy,capture_output=True)
            assert duplicate.returncode and b'Visually duplicates' in duplicate.stderr, duplicate.stderr
            assert not errors,errors
            browser.close()
        print('Interpreter:',interp['method']);print('PASS: browser region selection, exact crop pixels, persistent source, structured fallback, reversible evidence, board, brief, local agent API, genuine embeddings, visual duplicate rejection')
    finally:
        proc.terminate()
        proc.wait(timeout=10)

