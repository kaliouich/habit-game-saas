import type { Metadata } from "next";
import { boardThemeCss, resolveBoardSkin } from "@/lib/config";
import { getCurrentUser } from "@/lib/user";

// Contenu personnel derrière l'auth : ne doit jamais être indexé (robots.ts bloque déjà le crawl).
export const metadata: Metadata = {
  robots: { index: false, follow: false },
};

export default async function AppLayout({ children }: { children: React.ReactNode }) {
  const user = await getCurrentUser();
  // Valeurs issues de BOARD_SKINS uniquement, jamais de la saisie utilisateur.
  const theme = boardThemeCss(resolveBoardSkin(user.boardSkin, user.plan));
  return (
    <>
      {theme && <style dangerouslySetInnerHTML={{ __html: theme }} />}
      {children}
    </>
  );
}
