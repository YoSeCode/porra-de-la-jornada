import {
  Body, Button, Container, Head, Html, Preview, Section, Text, Tailwind, Hr,
} from "@react-email/components";

interface RoundReminderEmailProps {
  username: string;
  poolName: string;
  roundName: string;
  closesAt: string;
  pickUrl: string;
  poolType: "SURVIVOR" | "EXACT_SCORE";
}

export default function RoundReminderEmail({
  username = "usuario",
  poolName = "Mi Porra",
  roundName = "Jornada 1",
  closesAt = "mañana a las 18:00",
  pickUrl = "https://porradelajornada.es",
  poolType = "SURVIVOR",
}: RoundReminderEmailProps) {
  return (
    <Html lang="es">
      <Head />
      <Preview>⏰ Recuerda hacer tu elección en "{poolName}" — cierra {closesAt}</Preview>
      <Tailwind>
        <Body className="bg-[#0f1117] font-sans">
          <Container className="mx-auto max-w-[600px] py-8 px-4">
            <Section className="text-center mb-8">
              <Text className="text-3xl font-extrabold text-[#f97316] m-0">🏆 Porra de la Jornada</Text>
            </Section>

            <Section className="bg-[#1a1d27] rounded-2xl p-8 border border-[#f97316]/30 mb-6">
              <Text className="text-4xl text-center m-0 mb-4">⏰</Text>
              <Text className="text-2xl font-bold text-white mb-2">¡Se acaba el tiempo!</Text>
              <Text className="text-[#9ca3af] mb-4">
                Hola <strong className="text-white">{username}</strong>, aún no has realizado tu{" "}
                {poolType === "SURVIVOR" ? "elección" : "predicción"} para{" "}
                <strong className="text-white">{roundName}</strong> en la porra{" "}
                <strong className="text-white">"{poolName}"</strong>.
              </Text>

              <Section className="bg-[#ef4444]/10 border border-[#ef4444]/30 rounded-xl p-4 mb-6">
                <Text className="text-[#ef4444] font-bold m-0 text-center">
                  Cierre: {closesAt}
                </Text>
              </Section>

              <Button
                href={pickUrl}
                className="bg-[#f97316] text-white font-semibold py-3 px-6 rounded-xl text-center block"
              >
                {poolType === "SURVIVOR" ? "Hacer mi elección ahora" : "Hacer mis predicciones ahora"}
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
