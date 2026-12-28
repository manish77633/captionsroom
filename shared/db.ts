import mongoose from 'mongoose';

const { Schema, model } = mongoose;
const id = Schema.Types.ObjectId;
const adminChange = new Schema({
  actor:{type:id,required:true}, action:{type:String,required:true}, reason:String,
  before:Schema.Types.Mixed, after:Schema.Types.Mixed, at:{type:Date,required:true},
},{_id:false});
export const User = model('User', new Schema({
  email:{type:String,unique:true,required:true}, name:{type:String,required:true}, hash:{type:String,select:false},
  googleSubject:{type:String,unique:true,sparse:true}, picture:String,
  profile:{phone:String,language:String,gender:String,address1:String,address2:String,city:String,state:String,postalCode:String,country:String},
  role:{type:String,default:'user'}, disabled:{type:Boolean,default:false}, lastSeen:Date,
  adminWebPlan:{type:String,enum:['web-creator','web-studio']}, deletionStartedAt:Date,
  storageLimit:{type:Number,default:5*1024**3}, jobLimit:{type:Number,default:2},
  quotaLeaseUntil:Date, quotaLeaseToken:String,
  clipperUsage:{month:String,seconds:Number},
  sessionVersion:{type:Number,default:0}, adminChanges:[adminChange], generationCredits:[new Schema({key:String,month:Date,minutes:Number},{_id:false})],
  emailVerifiedAt:Date, emailVerificationHash:{type:String,select:false},
  emailVerificationExpires:Date, emailVerificationSentAt:Date, emailVerificationDeliveredAt:Date,
  resetHash:{type:String,select:false}, resetExpiry:Date,
  templates:{type:[Schema.Types.Mixed],default:[]},
},{timestamps:true}));

export const Subscription = model('Subscription',new Schema({
  owner:{type:id,ref:'User',required:true,index:true}, mode:{type:String,required:true}, providerId:{type:String,required:true,unique:true},
  plan:{type:String,required:true}, providerPlanId:{type:String,required:true}, checkoutUrl:{type:String,required:true},
  status:{type:String,required:true}, eventTime:{type:Number,default:0}, paidThrough:Date, cancelScheduled:Boolean,
},{timestamps:true}));

export const SubscriptionPayment = model('SubscriptionPayment',new Schema({
  owner:{type:id,ref:'User',required:true,index:true}, mode:{type:String,required:true}, providerId:{type:String,required:true,unique:true},
  subscriptionId:{type:String,required:true}, plan:{type:String,required:true},
  amount:{type:Number,required:true}, currency:{type:String,required:true}, paidAt:{type:Date,required:true}, invoiceId:String,
}));
export const Session = model('Session', new Schema({
  user:{type:id,index:true,required:true}, tokenHash:{type:String,unique:true,required:true}, version:Number, tab:String,
  previousTokenHash:{type:String,index:true,sparse:true},
  expires:{type:Date,expires:0,required:true},
}));
const project = new Schema({
  owner:{type:id,required:true,index:true}, name:{type:String,required:true}, source:String,
  uploadKey:String, uploadMime:String, uploadBytes:Number, uploadExpires:Date,
  uploadMultipartId:String, uploadToken:String,
  preview:String, thumbnail:String, bytes:Number, previewBytes:Number, thumbnailBytes:Number, duration:Number, width:Number, height:Number,
  fps:Number, audio:Boolean, videoCodec:String, audioCodec:String, format:String,
  revision:{type:Number,default:0}, editor:{type:Schema.Types.Mixed,required:true}, localMediaKey:String,
  transcript:Schema.Types.Mixed, preparedBy:String, transcribedBy:String, deleted:{type:Boolean,default:false}, archivedAt:Date,
  cleanupPending:Boolean, cleanupCheckedAt:Date,
},{timestamps:true});
project.index({owner:1,deleted:1,updatedAt:-1});
project.index({uploadExpires:1},{sparse:true});
project.index({cleanupPending:1,cleanupCheckedAt:1},{partialFilterExpression:{cleanupPending:true}});
export const Project = model('Project', project);
const job = new Schema({
  owner:{type:id,ref:'User',required:true,index:true}, project:{type:id,ref:'Project',required:true,index:true},
  kind:{type:String,required:true}, status:{type:String,default:'queued'}, progress:{type:Number,default:0},
  active:{type:Boolean,default:true}, snapshot:Schema.Types.Mixed, error:String, result:String, bytes:Number,
  localExportName:String,
  usage:Schema.Types.Mixed, apiCalls:Number, apiTokens:Number, generationSeconds:Number,
  retryOf:id, exportPurchase:{type:id,sparse:true,unique:true}, adminChange,
  reconciliations:{type:Number,default:0}, maintenanceCheckedAt:Date,
  exportedTemplates:{type:[String],default:undefined},
},{timestamps:true});
job.index({retryOf:1},{sparse:true,unique:true});
job.index({project:1,kind:1},{unique:true,partialFilterExpression:{active:true}});
job.index({owner:1,active:1,createdAt:-1});
job.index({owner:1,kind:1,createdAt:-1});
job.index({active:1,maintenanceCheckedAt:1,updatedAt:1});
job.index({exportedTemplates:1,owner:1},{partialFilterExpression:{exportedTemplates:{$exists:true}}});
export const Processing = model('Processing',job);


const exportPurchase=new Schema({
  owner:{type:id,required:true,index:true},mode:{type:String,enum:['test','live'],required:true},
  orderId:{type:String,required:true,unique:true},open:{type:Boolean,default:true},paidAt:Date,
},{timestamps:true});
exportPurchase.index({owner:1,mode:1},{unique:true,partialFilterExpression:{open:true}});
export const ExportPurchase=model('ExportPurchase',exportPurchase);

export const TemplateOrderConfig = model('TemplateOrderConfig', new Schema({
  _id:String, revision:{type:Number,required:true}, presets:[String], motion:[String],
  removed:[String], sectionOrder:[String], layout:Schema.Types.Mixed,
  adminChanges:[adminChange],
}));

export const OnboardingCatalog = model('OnboardingCatalog', new Schema({
  _id:String, revision:{type:Number,required:true}, videos:{type:[Schema.Types.Mixed],required:true},
  adminChanges:[adminChange],
}));
