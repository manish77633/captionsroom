import request from 'supertest';
import jwt from 'jsonwebtoken';
import { afterAll, describe, expect, it, vi } from 'vitest';
import { Processing, Project, Session, User } from '../../shared/db.js';

vi.mock('bullmq',()=>({
  Queue:class {
    on(){}
    async close(){}
  },
}));
import { createApp, envSchema } from './app.js';

const origin='http://localhost:3000';
const testEnv=envSchema.parse({
  FRONTEND_URL:origin,JWT_ACCESS_SECRET:'test-access-secret-not-for-production',
  JWT_REFRESH_SECRET:'test-refresh-secret-not-for-production',NODE_ENV:'test',
  MONGODB_URI:'mongodb://127.0.0.1:27017/captionroom',
  REDIS_URL:'redis://127.0.0.1:6379',R2_ENDPOINT:'https://example.invalid',
  R2_ACCESS_KEY_ID:'unused',R2_SECRET_ACCESS_KEY:'unused',R2_BUCKET_NAME:'unused',
});
const {app,close}=createApp(testEnv);
afterAll(close);

describe('API boundaries',()=>{
  it('publishes template usage totals without exposing account data',async()=>{
    const aggregate=vi.spyOn(Processing,'aggregate').mockResolvedValue([{_id:'Reading focus',users:4}]);
    try {
      const response=await request(app).get('/api/templates/usage');
      expect(response.status).toBe(200);
      expect(response.body).toEqual({'Reading focus':4});
    }finally{
      aggregate.mockRestore();
    }
  });
  it('rejects mutation requests from an external origin before handling credentials',async()=>{
    const response=await request(app).post('/api/auth/login').set('Origin','https://other.invalid').send({});
    expect(response.status).toBe(403);
    expect(response.headers['access-control-allow-origin']).toBeUndefined();
  });
  it('permits a credentialed preflight from the configured frontend',async()=>{
    const response=await request(app).options('/api/projects').set('Origin',origin);
    expect(response.status).toBe(204);
    expect(response.headers['access-control-allow-origin']).toBe(origin);
    expect(response.headers['access-control-allow-credentials']).toBe('true');
  });
  it('requires authentication for project and media reads',async()=>{
    for(const endpoint of ['/api/projects','/api/v1/projects','/api/jobs/0123456789abcdef01234567/download','/api/admin']){
      const response=await request(app).get(endpoint);
      expect(response.status).toBe(401);
      expect(response.body.error).toBe('Sign in to continue');
    }
  });
  it('validates signup inputs before database access',async()=>{
    const response=await request(app).post('/api/auth/signup').set('Origin',origin).send({name:'Editor',email:'bad-email',password:'short'});
    expect(response.status).toBe(400);
    expect(response.body.error).toBeTruthy();
  });
  it('reports that recovery is unavailable without mail configuration',async()=>{
    const response=await request(app).post('/api/auth/forgot').set('Origin',origin).send({email:'editor@example.com'});
    expect(response.status).toBe(503);
    expect(response.body.error).toBe('Password recovery email is unavailable');
  });
  it('keeps a signed-in account to one active project',async()=>{
    const owner='0123456789abcdef01234567', project='0123456789abcdef01234569';
    const access=jwt.sign({sid:'0123456789abcdef01234568'},testEnv.JWT_ACCESS_SECRET,{subject:owner});
    const sessionMock=vi.spyOn(Session,'exists').mockResolvedValue({_id:owner} as never);
    const userMock=vi.spyOn(User,'findOne').mockResolvedValue({_id:owner} as never);
    const leaseMock=vi.spyOn(User,'updateOne').mockResolvedValue({modifiedCount:1} as never);
    const slotMock=vi.spyOn(Project,'exists').mockResolvedValueOnce(null).mockResolvedValueOnce({_id:project} as never);
    const createMock=vi.spyOn(Project,'create').mockResolvedValue({_id:project} as never);
    const createProject=()=>request(app).post('/api/projects').set('Origin',origin)
      .set('Cookie',`cr_access=${access}`).send({name:'My clip'});
    try {
      expect((await createProject()).status).toBe(201);
      const blocked=await createProject();
      expect(blocked.status).toBe(409);
      expect(blocked.body.error).toContain('Delete your existing project');
      expect(slotMock).toHaveBeenCalledWith({owner,deleted:false});
      expect(createMock).toHaveBeenCalledTimes(1);
      expect(leaseMock).toHaveBeenCalledTimes(4);
    } finally {
      [sessionMock,userMock,leaseMock,slotMock,createMock].forEach(mock=>mock.mockRestore());
    }
  });
});

