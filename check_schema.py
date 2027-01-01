"""Run against a disposable empty PostgreSQL database with psycopg 3 and TEST_DATABASE_URL,
or use --sqlite for a portable relational smoke test only. Never supply a production URL.
"""
import os, pathlib, sys, uuid
schema=pathlib.Path(__file__).with_name('schema.sql').read_text()
if '--sqlite' in sys.argv:
    import sqlite3
    conn=sqlite3.connect(':memory:')
    conn.execute('PRAGMA foreign_keys=ON')
    conn.executescript(schema)
    rejected=sqlite3.IntegrityError
    token='?'
else:
    import psycopg
    conn=psycopg.connect(os.environ['TEST_DATABASE_URL'],autocommit=True)
    conn.execute(schema)
    rejected=psycopg.IntegrityError
    token='%s'
def add(table,**kwargs):
    sql='INSERT INTO '+table+' ('+','.join(kwargs)+') VALUES ('+','.join([token]*len(kwargs))+')'
    conn.execute(sql,tuple(kwargs.values()))
def fails(table,**kwargs):
    try: add(table,**kwargs)
    except rejected: return
    raise AssertionError('Should reject '+table)
u,p,q,s,s2,f,g,a,b,i,h,j,k=[str(uuid.uuid4()) for _ in range(13)]
add('app_user',id=u,issuer='test',subject_id='1',display_name='Reviewer')
for project in [p,q]:
    add('project',id=project,title='Synthetic pilot')
    add('membership',project_id=project,user_id=u,role='pm')
for rev,sub,file,page in [(0,s,f,a),(1,s2,g,b)]:
    add('submission',project_id=p,id=sub,stage='90',revision=rev,created_by=u)
    add('source_file',project_id=p,id=file,object_key=file,file_name='plan.pdf',sha256='0'*64,
        bytes=100,kind='pdf',processing='ready',uploaded_by=u)
    add('package_file',project_id=p,submission_id=sub,file_id=file,slot='plan')
    add('pdf_page',project_id=p,id=page,file_id=file,page_no=23+rev,sheet_no='E-4',
        pdf_view='[0,0,500,600]',rotation=0)
issue=dict(project_id=p,id=i,number=18,origin_id=s,author_id=u,body='Check revision',status='issued')
add('issue',**issue)
for overrides in [dict(project_id=q),dict(id=k),dict(id=k,number=19,status='closed')]:
    fails('issue',**(issue|overrides))
pin=dict(project_id=p,id=h,issue_id=i,submission_id=s,file_id=f,page_id=a,kind='pdf',
         purpose='origin',geometry='{"shape":"point","points":[[1,2]]}',author_id=u)
add('anchor',**pin)
for overrides in [dict(page_id=b),dict(submission_id=s2),dict(file_id=None),dict(kind='map')]:
    fails('anchor',**(pin|dict(id=k)|overrides))
add('anchor',**(pin|dict(id=j,submission_id=s2,file_id=g,page_id=b,purpose='revision',prior_id=h)))
event=dict(project_id=p,id=k,issue_id=i,submission_id=s2,actor_id=u,event_version=1,
           action='verify_close',visibility='shared',changes='{}',request_id=k)
fails('review_event',**event)
add('review_event',**(event|dict(evidence_id=j)))
assert conn.execute('SELECT count(*) FROM anchor').fetchone()[0]==2
print('PASS • 2 revision anchors retained, 8 invalid operations rejected')
conn.close()
