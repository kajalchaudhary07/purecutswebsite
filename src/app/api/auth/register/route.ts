import { NextRequest } from "next/server";

import {
  GET as registrationGet,
  POST as registrationPost,
} from "../login/register/route";


export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET() {
  return registrationGet();
}

export async function POST(request: NextRequest) {
  return registrationPost(request);
}
