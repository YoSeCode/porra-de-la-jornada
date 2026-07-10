import {
  Body, Button, Container, Head, Hr, Html, Img,
  Preview, Section, Text, Tailwind,
} from "@react-email/components";

interface WelcomeEmailProps {
  username: string;
  loginUrl: string;
  welcomePoints?: number;
}

export default function WelcomeEmail({
  username = "campeón",
  loginUrl = "https://porradelajornada.es/dashboard",
  welcomePoints = 100,
}: WelcomeEmailProps) {
  return (
    <Html lang="es">
      <Head />
      <Preview>¡Bienvenido a Porra de la Jornada! Tienes {welcomePoints} Coronas esperándote.</Preview>
      <Tailwind>
        <Body className="bg-[#0f1117] font-sans">
          <Container className="mx-auto max-w-[600px] py-8 px-4">
            {/* Header */}
            <Section className="text-center mb-8">
              <Text className="text-3xl font-extrabold text-[#f97316] m-0">🏆 Porra de la Jornada</Text>
            </Section>

            {/* Hero */}
            <Section className="bg-[#1a1d27] rounded-2xl p-8 border border-[#2d3148] mb-6">
              <Text className="text-2xl font-bold text-white mb-2">
                ¡Bienvenido, {username}!
              </Text>
              <Text className="text-[#9ca3af] mb-6">
                Ya eres parte de la comunidad. Hemos añadido{" "}
                <strong className="text-[#f97316]">{welcomePoints} Coronas (CR)</strong>{" "}
                a tu cuenta como regalo de bienvenida.
              </Text>
              <Button
                href={loginUrl}
                className="bg-[#f97316] text-white font-semibold py-3 px-6 rounded-xl text-center block"
              >
                Entrar a mi cuenta
              </Button>
            </Section>

            {/* Features */}
            <Section className="mb-6">
              <Text className="text-white font-semibold mb-4">¿Qué puedes hacer?</Text>
              {[
                { emoji: "⚡", title: "Porra Supervivencia", desc: "Elige un equipo ganador cada jornada" },
                { emoji: "⭐", title: "Marcador Exacto", desc: "Predice el resultado exacto de cada partido" },
                { emoji: "👥", title: "Invita a tus amigos", desc: "Crea porras privadas y compite con los tuyos" },
              ].map((f) => (
                <Section key={f.title} className="bg-[#21253a] rounded-xl p-4 mb-3 border border-[#2d3148]">
                  <Text className="m-0">
                    <span className="text-xl">{f.emoji}</span>{" "}
                    <strong className="text-white">{f.title}</strong>{" "}
                    <span className="text-[#9ca3af]">— {f.desc}</span>
                  </Text>
                </Section>
              ))}
            </Section>

            <Hr className="border-[#2d3148] mb-6" />

            <Text className="text-[#6b7280] text-xs text-center">
              Este mensaje fue enviado a tu cuenta en Porra de la Jornada.
              Si no creaste esta cuenta, puedes ignorar este correo.
              <br />
              © {new Date().getFullYear()} Porra de la Jornada · porradelajornada.es
            </Text>
          </Container>
        </Body>
      </Tailwind>
    </Html>
  );
}
