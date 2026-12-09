import mongoose from 'mongoose';

const {Schema,model}=mongoose;
const event=new Schema({
  actor:{type:Schema.Types.ObjectId,required:true,index:true},
  action:{type:String,required:true,index:true},
  target:{type:String,required:true,index:true},
  at:{type:Date,required:true},
  ip:String,
  userAgent:String,
  reason:String,
  after:Schema.Types.Mixed,
},{versionKey:false});
event.index({at:-1,_id:-1});
export const AuditEvent=model('AuditEvent',event);
