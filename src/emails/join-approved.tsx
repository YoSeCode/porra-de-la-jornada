import {
  Body, Button, Container, Head, Html, Preview, Section, Text, Tailwind, Hr,
} from "@react-email/components";

interface JoinApprovedEmailProps {
  username: string;
  poolName: string;
  poolUrl: string;
  accountsGranted: number;
  accountNames?: string[];
}

export default function JoinApprovedEmail({
  username = "usuario",
  poolName = "Mi Porra",
  poolUrl = "https://porradelajornada.es",
  accountsGranted = 1,
  accountNames = [],
}: JoinApprovedEmailProps) {
  return (
    <Html lang="es">
      <Head />
      <Preview>¡Tu solicitud a "{poolName}" ha sido aprobada!</Preview>
      <Tailwind>
        <Body className="bg-[#0f1117] font-sans">
          <Container className="mx-auto max-w-[600px] py-8 px-4">
            <Section className="text-center mb-8">
              <Text className="text-3xl font-extrabold text-[#f97316] m-0">🏆 Porra de la Jornada</Text>
            </Section>

            <Section className="bg-[#1a1d27] rounded-2xl p-8 border border-[#22c55e]/30 mb-6">
              <Text className="text-4xl text-center m-0 mb-4">🎉</Text>
              <Text className="text-2xl font-bold text-white mb-2">¡Solicitud aprobada!</Text>
              <Text className="text-[#9ca3af] mb-4">
                Hola <strong className="text-white">{username}</strong>, tu solicitud para unirte a{" "}
                <strong className="text-white">"{poolName}"</strong> ha sido aprobada.
              </Text>

              {accountsGranted > 1 && (
                <Section className="bg-[#21253a] rounded-xl p-4 mb-4 border border-[#2d3148]">
                  <Text className="text-[#9ca3af] m-0">
                    Se te han asignado{" "}
                    <strong className="text-[#f97316]">{accountsGranted} cuentas</strong>.
                    {accountNames.length > 0 && (
                      <span> Tus nombres: <strong className="text-white">{accountNames.join(", ")}</strong></span>
                    )}
                  </Text>
                </Section>
              )}

              <Button
                href={poolUrl}
                className="bg-[#22c55e] text-white font-semibold py-3 px-6 rounded-xl text-center block"
              >
                Ir a la porra ahora
              </Button>
            </Section>

            <Hr className="border-[#2d3148] mb-6" />
            <Text className="text-[#6b7280] text-xs text-center">
              © {new Date().getFullYear()} Porra de la Jornada · porradelajornada.es
            </Text>
          </Container>
        </Body>
      </Tailwind>
    </Html>
  );
}
