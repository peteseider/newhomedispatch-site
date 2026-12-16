#!/usr/bin/env python3
# Strips em and en dashes from buyer-facing page text and page scripts (brand rule:
# never use em or en dashes in buyer-facing copy). Edits text nodes only, never
# attributes, never markup. Refuses any file whose tag sequence would change.
# Usage: python3 scripts/strip-dashes.py [repo_root]   (edits in place)
import re,glob,os,sys,shutil
ROOT=sys.argv[1] if len(sys.argv)>1 else '.'; OUT=sys.argv[2] if len(sys.argv)>2 else ROOT
EM='—'; EN='–'
ent=re.compile(r'&mdash;|&#8212;|&#x2014;',re.I); enent=re.compile(r'&ndash;|&#8211;|&#x2013;',re.I)
def norm(t):
    t=ent.sub(EM,t); t=enent.sub(EN,t); return t
def fix_text(t,in_title,prev=''):
    t=norm(t)
    if t.strip()==EM: return t.replace(EM,'n/a')
    if EM not in t and EN not in t: return t
    # a dash that opens a block (<li>, <p>, <td>...) is a list marker: drop it
    if re.match(r'\s*'+EM,t) and prev.startswith('<') and not prev.startswith('</'):
        t=re.sub(r'^\s*'+EM+r'\s*','',t)
    t=t.replace('San Marcos '+EN+' Buda '+EN+' Kyle','San Marcos, Buda, Kyle')
    t=re.sub(r'(?<=\d)\s?'+EN+r'\s?(?=[A-Za-z])',' to ',t)
    t=re.sub(r'(?<=\d) '+EN+r' (?=\d)',' to ',t)
    t=re.sub(r'(?<=[A-Za-z\)]) '+EN+' (?=[A-Z])',': ',t)
    sep=' | ' if in_title else ', '
    t=re.sub(r'\s+'+EM+r'\s+',sep,t)           # spaced em dash
    t=re.sub(r'\s*'+EM+r'\s*',sep if in_title else ', ',t)  # tight em dash
    t=re.sub(r'(?<=[\d%A-Za-z\)])\s?'+EN+r'\s?(?=[\$\d~])',' to ',t) # ranges
    t=re.sub(r'(?<=[A-Za-z])'+EN+r'(?=[A-Za-z])','-',t)                # Austin-Central
    return t
def fix_js(b):
    b=b.replace('\\u2014',EM).replace('\\u2013',EN)
    b=re.sub(r"(['\"`])"+EM+r"\1",r"\1n/a\1",b)          # '—' placeholder
    b=re.sub(r'\s+'+EM+r'\s+',', ',b)
    b=re.sub(r'\s*'+EM+r'\s*',', ',b)
    b=re.sub(r'(?<=[\d%A-Za-z\)])\s?'+EN+r'\s?(?=[\$\d~])',' to ',b)
    b=re.sub(r'(?<=[A-Za-z])'+EN+r'(?=[A-Za-z])','-',b)
    b=re.sub(r' '+EN+' ',': ',b)
    return b
def process(s):
    out=[];skip=None;title=False;prev=''
    for m in re.finditer(r'<!--.*?-->|<[^>]+>|[^<]+',s,re.S):
        tok=m.group(0)
        if tok.startswith('<!--'): out.append(tok); continue
        if tok.startswith('<'):
            tl=tok.lower()
            mm=re.match(r'<(/?)(script|style|textarea|pre|code)\b',tl)
            if mm: skip=None if mm.group(1) else mm.group(2)
            if re.match(r'<title\b',tl): title=True
            if tl.startswith('</title'): title=False
            out.append(tok); prev=tok
        else:
            if skip=='script': out.append(fix_js(tok))
            elif skip in ('style',): out.append(tok)
            elif skip in ('textarea','pre','code'): out.append(tok)
            else: out.append(fix_text(tok,title,prev))
    return ''.join(out)
files=[f for pat in ('*.html','builders/*.html','communities/*.html','reports/*.html') for f in glob.glob(os.path.join(ROOT,pat))]
files+= [os.path.join(ROOT,x) for x in ('nav.js','analytics.js','assistant-launcher.js','entity-intel.js','forms.js','trend-module.js')]
changed=0
for f in files:
    rel=os.path.relpath(f,ROOT)
    s=open(f,encoding='utf-8').read()
    o=process(s) if f.endswith('.html') else fix_js(s)
    if o!=s:
        if f.endswith('.html'):
            strip=lambda x: re.findall(r'<[^>]+>',re.sub(r'(?is)<script\b[^>]*>.*?</script>','<script></script>',x))
            if strip(o)!=strip(s):
                print('SKIPPED (markup would change):',rel); continue
        d=os.path.join(OUT,rel); os.makedirs(os.path.dirname(d),exist_ok=True)
        open(d,'w',encoding='utf-8').write(o); changed+=1
print('changed',changed,'of',len(files))
