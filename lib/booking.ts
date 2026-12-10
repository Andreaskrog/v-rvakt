import {LEGACY_BOOKING_SIZES,wholeArea} from "./estimate-prices";
import {WINTER_SERVICES} from "./winter-services";
import { z } from "zod";
import { PLACES, osloDay } from "./weather";
export const bookingSchema=z.object({
  id:z.string().uuid(), name:z.string().trim().min(2,"Skriv inn navnet ditt.").max(100),
  phone:z.string().trim().regex(/^(?:\+47\s?)?[2-9][\d\s]{7,12}$/, "Skriv inn et gyldig norsk telefonnummer.").transform(s=>s.replace(/\s/g,"")),
  email:z.string().trim().email("Skriv inn en gyldig e-postadresse.").max(180),
  address:z.string().trim().min(4,"Skriv inn gateadresse.").max(200), postcode:z.string().regex(/^\d{4}$/, "Postnummer må ha fire siffer."),
  place:z.string().refine(s=>PLACES.some(p=>p.id===s),"Velg et område."),
  service:z.enum(WINTER_SERVICES),
  property:z.enum(["Privat bolig","Hytte","Borettslag / sameie","Næring"]),
  size:z.string().max(20).refine(s=>LEGACY_BOOKING_SIZES.some(x=>x===s)||s.endsWith(" m²")&&wholeArea(s.slice(0,-3))!==null,"Oppgi areal i hele kvadratmeter."),
  special:z.boolean().optional().default(false),
  timing:z.enum(["Så snart som mulig","Ønsket dato","Sesongavtale"]), date:z.string().max(10),
  notes:z.string().trim().max(1500), consent:z.literal(true),
}).superRefine((v,ctx)=>{
  if(v.timing==="Ønsket dato" && (!/^\d{4}-\d{2}-\d{2}$/.test(v.date)||!Number.isFinite(Date.parse(v.date))||new Date(v.date).toISOString().slice(0,10)!==v.date||v.date<osloDay(Date.now()))) ctx.addIssue({code:"custom",path:["date"],message:"Velg dagens dato eller en senere dato."});
  if(!/^\d{8}$/.test(v.phone.replace(/^\+47/,"")))ctx.addIssue({code:"custom",path:["phone"],message:"Telefonnummeret skal ha åtte siffer, eventuelt med +47."});
});
