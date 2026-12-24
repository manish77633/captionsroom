import {randomBytes} from 'node:crypto';
import {Router} from 'express';
import type {Pool, RowDataPacket, ResultSetHeader} from 'mysql2/promise';
import {z} from 'zod';
import {defaultStyle, editorSchema} from '../../shared/editor.js';
import {exportPolicies, type MediaLimits} from '../../shared/export-policy.js';
import {hasControlChars} from './security.js';

export const browserProjectLimits:MediaLimits={tier:'free',clipSeconds:exportPolicies.free.clipSeconds};
const id=z.string().regex(/^[a-f0-9]{24}$/);
const name=z.string().trim().min(1).max(100).refine(value=>!hasControlChars(value),'Invalid characters in project name');
type ProjectRow=RowDataPacket & {
  id:string; name:string; editor:unknown; revision:number; media_key:string|null;
  duration:number|null; archived_at:Date|null; updated_at:Date;
};
const summary=(row:ProjectRow)=>({
  id:row.id,name:row.name,duration:row.duration,updatedAt:row.updated_at,archivedAt:row.archived_at,
  localMedia:Boolean(row.media_key),playback:null,thumbnail:null,status:row.media_key?'Ready':'Awaiting video',
});

export function mysqlProjects(pool:Pool,resolveLimits:(account:{id:string;role:string;admin_web_plan?:string|null})=>Promise<MediaLimits>=async()=>browserProjectLimits){
  const routes=Router();
  routes.get('/',async(req,res)=>{
    const owner:string=res.locals.account.id;
    const {search,sort,page,drafts}=z.object({search:z.string().max(100).default(''),sort:z.enum(['recent','name']).default('recent'),
      page:z.coerce.number().int().min(1).max(1000).default(1),drafts:z.literal('true').optional()}).parse(req.query);
    const [[rows],[active]]=await Promise.all([
      pool.execute<ProjectRow[]>(`SELECT id,name,media_key,duration,archived_at,updated_at FROM browser_projects
        WHERE owner_id=? AND LOCATE(LOWER(?),LOWER(name))>0 ${drafts?'AND archived_at IS NOT NULL':''}
        ORDER BY ${sort==='name'?'name,id':'updated_at DESC,id'} LIMIT 25 OFFSET ?`,[owner,search,(page-1)*24]),
      pool.execute<ProjectRow[]>('SELECT id,name,media_key FROM browser_projects WHERE active_owner=?',[owner]),
    ]);
    const project=active[0];
    const isAdmin=res.locals.account.role==='admin';
    res.json({projects:rows.slice(0,24).map(summary),more:rows.length>24,slotOccupied:isAdmin?false:Boolean(project),
      activeProject:project?{id:project.id,name:project.name,uploaded:Boolean(project.media_key),uploading:false}:null});
  });
  routes.post('/',async(req,res)=>{
    const fields=z.object({name}).strict().parse(req.body);
    const projectId=randomBytes(12).toString('hex');
    try{
      const owner:string=res.locals.account.id;
      const activeOwner=res.locals.account.role==='admin'?null:owner;
      await pool.execute('INSERT INTO browser_projects (id,owner_id,active_owner,name,editor) VALUES (?,?,?,?,?)',
        [projectId,owner,activeOwner,fields.name,JSON.stringify({captions:[],style:defaultStyle})]);
    }catch(error){
      if((error as {code?:string}).code!=='ER_DUP_ENTRY') throw error;
      res.status(409).json({error:'Save or discard your current project before creating another'});return;
    }
    res.status(201).json({id:projectId});
  });
  routes.get('/:id',async(req,res)=>{
    const [rows]=await pool.execute<ProjectRow[]>('SELECT * FROM browser_projects WHERE id=? AND owner_id=?',
      [id.parse(req.params.id),res.locals.account.id]);
    const project=rows[0];
    if(!project){res.status(404).json({error:'Project unavailable'});return;}
    const editor=editorSchema.parse(typeof project.editor==='string'?JSON.parse(project.editor):project.editor);
    const mediaLimits=await resolveLimits(res.locals.account);
    res.json({...summary(project),editor,revision:project.revision,localMediaKey:project.media_key??undefined,
      video:null,uploaded:Boolean(project.media_key),accountPreview:true,browserProject:true,mediaLimits});
  });
  routes.put('/:id/local-editor',async(req,res)=>{
    const projectId=id.parse(req.params.id);
    const mediaLimits=await resolveLimits(res.locals.account);
    const fields=z.object({revision:z.number().int().nonnegative(),editor:editorSchema,
      mediaKey:z.string().regex(/^[a-f0-9]{24}:v1:[a-f0-9]{64}$/),duration:z.number().positive().max(mediaLimits.clipSeconds)}).strict().parse(req.body);
    if(!fields.mediaKey.startsWith(projectId+':') || fields.editor.captions.some(cue=>cue.end>fields.duration+.001)){
      res.status(400).json({error:'Caption timing or video identity is invalid'});return;
    }
    const [updated]=await pool.execute<ResultSetHeader>(`UPDATE browser_projects SET editor=?,media_key=?,duration=?,revision=revision+1
      WHERE id=? AND owner_id=? AND revision=?`,
      [JSON.stringify(fields.editor),fields.mediaKey,fields.duration,projectId,res.locals.account.id,fields.revision]);
    if(!updated.affectedRows){res.status(409).json({error:'Project changed or is unavailable. Reload before saving.'});return;}
    res.json({revision:fields.revision+1});
  });
  routes.patch('/:id',async(req,res)=>{
    const fields=z.object({name}).strict().parse(req.body);
    const [updated]=await pool.execute<ResultSetHeader>('UPDATE browser_projects SET name=? WHERE id=? AND owner_id=?',
      [fields.name,id.parse(req.params.id),res.locals.account.id]);
    if(!updated.affectedRows){res.status(404).json({error:'Project unavailable'});return;}
    res.json({});
  });
  routes.post('/:id/archive',async(req,res)=>{
    const [updated]=await pool.execute<ResultSetHeader>(`UPDATE browser_projects SET archived_at=COALESCE(archived_at,UTC_TIMESTAMP(3)),active_owner=NULL
      WHERE id=? AND owner_id=? AND media_key IS NOT NULL`,[id.parse(req.params.id),res.locals.account.id]);
    if(!updated.affectedRows){res.status(409).json({error:'Save a video before archiving the project'});return;}
    res.json({});
  });
  routes.delete('/:id',async(req,res)=>{
    const [removed]=await pool.execute<ResultSetHeader>('DELETE FROM browser_projects WHERE id=? AND owner_id=?',
      [id.parse(req.params.id),res.locals.account.id]);
    if(!removed.affectedRows){res.status(404).json({error:'Project unavailable'});return;}
    res.json({});
  });
  return routes;
}
