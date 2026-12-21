import { NewProjectLoader } from "@/components/loaders";

export default async function NewProjectPage({ searchParams }: { searchParams: Promise<{ template?: string }> }) {
  const { template } = await searchParams;
  return <NewProjectLoader template={template} />;
}
