import mongoose from 'mongoose';

const { Schema, model } = mongoose;
const id = Schema.Types.ObjectId;
export const User = model('User', new Schema({
  email:{type:String,unique:true,required:true}, name:{type:String,required:true}, hash:{type:String,required:true,select:false},
  role:{type:String,default:'user'}, disabled:{type:Boolean,default:false}, lastSeen:Date,
  storageLimit:{type:Number,default:5*1024**3}, jobLimit:{type:Number,default:2},
  quotaLeaseUntil:Date, quotaLeaseToken:String,
  resetHash:{type:String,select:false}, resetExpiry:Date,
  templates:{type:[Schema.Types.Mixed],default:[]},
},{timestamps:true}));
export const Session = model('Session', new Schema({
  user:{type:id,index:true,required:true}, tokenHash:{type:String,unique:true,required:true},
  expires:{type:Date,expires:0,required:true},
}));
const project = new Schema({
  owner:{type:id,required:true,index:true}, name:{type:String,required:true}, source:String,
  uploadKey:String, uploadMime:String, uploadBytes:Number, uploadExpires:Date,
  uploadMultipartId:String, uploadToken:String,
  preview:String, thumbnail:String, bytes:Number, previewBytes:Number, thumbnailBytes:Number, duration:Number, width:Number, height:Number,
  fps:Number, audio:Boolean, videoCodec:String, audioCodec:String, format:String,
  revision:{type:Number,default:0}, editor:{type:Schema.Types.Mixed,required:true},
  transcript:Schema.Types.Mixed, preparedBy:String, transcribedBy:String, deleted:{type:Boolean,default:false},
},{timestamps:true});
project.index({owner:1,deleted:1,updatedAt:-1});
project.index({uploadExpires:1},{sparse:true});
export const Project = model('Project', project);
const job = new Schema({
  owner:{type:id,required:true,index:true}, project:{type:id,required:true,index:true},
  kind:{type:String,required:true}, status:{type:String,default:'queued'}, progress:{type:Number,default:0},
  active:{type:Boolean,default:true}, snapshot:Schema.Types.Mixed, error:String, result:String, bytes:Number,
  usage:Schema.Types.Mixed, apiCalls:Number, apiTokens:Number,
  reconciliations:{type:Number,default:0}, maintenanceCheckedAt:Date,
  exportedTemplates:{type:[String],default:undefined},
},{timestamps:true});
job.index({project:1,kind:1},{unique:true,partialFilterExpression:{active:true}});
job.index({owner:1,active:1,createdAt:-1});
job.index({active:1,maintenanceCheckedAt:1,updatedAt:1});
job.index({exportedTemplates:1,owner:1},{partialFilterExpression:{exportedTemplates:{$exists:true}}});
export const Processing = model('Processing',job);

