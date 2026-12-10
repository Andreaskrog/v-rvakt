export type PriceOffer={
  revision:string;
  amount:number;
  scope:string;
  status:'offered'|'accepted'|'declined'|'expired';
  offeredAt:number;
  expiresAt:number;
  respondedAt:number|null;
};
export type PriceRow={revision:string;amount:number;scope:string;priceStatus:'offered'|'accepted'|'declined';offeredAt:number;expiresAt:number;respondedAt:number|null};
export function presentPrice(row:Partial<PriceRow>|null,now=Date.now()):PriceOffer|null{
  if(!row?.revision||!row.priceStatus||typeof row.amount!=='number'||typeof row.scope!=='string'||typeof row.offeredAt!=='number'||typeof row.expiresAt!=='number')return null;
  return {revision:row.revision,amount:row.amount,scope:row.scope,
    status:row.priceStatus==='offered'&&row.expiresAt<=now?'expired':row.priceStatus,
    offeredAt:row.offeredAt,expiresAt:row.expiresAt,respondedAt:row.respondedAt??null};
}
const kr=new Intl.NumberFormat('nb-NO',{minimumFractionDigits:0,maximumFractionDigits:2});
export const priceLabel=(amount:number)=>kr.format(amount/100)+' kr';
export const priceStates={offered:'Pristilbud klart',accepted:'Pris godkjent',declined:'Pristilbud avslått',expired:'Pristilbud utløpt'} as const;
export const priceColumns='p.revision,p.amount,p.scope,p.status AS priceStatus,p.offered_at AS offeredAt,p.expires_at AS expiresAt,p.responded_at AS respondedAt';
