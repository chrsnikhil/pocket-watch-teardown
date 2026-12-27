import type { Metadata } from "next";
import { Suspense } from "react";
import { ImportTeams } from "@/modules/admin/ImportTeams";
import { adminsOnly } from "@/modules/admin/me";

export const metadata: Metadata = { title: "Add teams" };

export default function AddPage() {
  return (
    <Suspense>
      <Add />
    </Suspense>
  );
}
async function Add() {
  await adminsOnly();
  return <ImportTeams />;
}
