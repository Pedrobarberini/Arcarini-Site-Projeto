# arcarini

App web em React + TypeScript, com Capacitor 8 para Android e iOS, para controlar os jogos do console arcarini por Bluetooth BLE ou Wi-Fi. Interface responsiva para toque e teclado, demonstração local, feedback tátil e sonoro, histórico de entradas e preferências salvas no navegador.

## Executar

```sh
npm install
npm run dev
```

O servidor inicia na porta 3000. `npm run build` verifica TypeScript e gera `dist/`. `npm test` executa os testes unitários e de interação. Os testes de navegador usam Chromium instalado em `/usr/bin/chromium` (ajuste `playwright.config.ts` em outro sistema). O Playwright inicia o servidor automaticamente quando necessário. Use `npm run test:unit` ou `npm run test:e2e` para executar uma suíte separadamente.

## Conectar ao console

O firmware precisa implementar o protocolo abaixo. Esta primeira versão não pressupõe um modelo de placa ou sistema do console. O modo de demonstração apenas testa os botões localmente: não conecta nem envia dados a hardware.

### Wi-Fi

1. Conecte o dispositivo e o console à mesma rede.
2. Inicie um servidor WebSocket no console.
3. No app, selecione Wi-Fi e informe o endereço, por exemplo `ws://192.168.4.1:81`.
4. Clique em **Conectar console**.

No navegador, uma página HTTPS exige `wss://` com certificado confiável. Para usar `ws://` na web, execute o app localmente em `http://localhost:3000`. O navegador pode solicitar permissão para acessar a rede local. No app Capacitor, a configuração permite `ws://` para o console na rede local. O endereço inicial é um exemplo configurável.

### Bluetooth

1. O console deve anunciar um serviço Bluetooth **BLE GATT** com uma característica que permita escrita.
2. Em **Configurações → Configurar**, informe os UUIDs do serviço e da característica definidos no firmware. UUIDs de 16, 32 e 128 bits são aceitos.
3. Selecione Bluetooth, clique em **Conectar console** e escolha o dispositivo no seletor do navegador.

Na web, Web Bluetooth exige HTTPS ou localhost e navegador compatível, como Chrome no Android/desktop ou Edge desktop. A disponibilidade varia conforme plataforma; Safari/iOS não oferece suporte direto. No aplicativo empacotado com Capacitor, Android e iOS usam o plugin nativo `@capacitor-community/bluetooth-le`, sem depender do Web Bluetooth. Bluetooth clássico, SPP e pareamento automático não são implementados. Não há descoberta de redes Wi-Fi nem provisionamento de senha: o console precisa estar acessível pela rede previamente.

## Protocolo de comandos v1.1

Cada pressionamento ou soltura produz um objeto JSON UTF-8 em uma mensagem WebSocket ou escrita GATT, sem delimitador adicional:

```json
{"b":"A","v":1}
```

`v: 1` significa pressionado, `v: 0` significa solto. `b` pode ser `UP`, `DOWN`, `LEFT`, `RIGHT`, `A`, `B`, `X`, `Y`, `L1`, `R1`, `L2`, `R2`, `START` ou `SELECT`. O maior pacote tem 20 bytes e cabe no payload ATT padrão. Escritas Bluetooth são serializadas para preservar a ordem. O app não envia informações pessoais.

### Analógicos (extensão v1.1)

Os comandos digitais acima permanecem iguais. Cada analógico envia um pacote próprio:

```json
{"a":[0,75,-30]}
```

- `a[0]`: `0` para esquerdo (L), `1` para direito (R).
- `a[1]`: eixo X inteiro entre `-100` (esquerda) e `100` (direita).
- `a[2]`: eixo Y inteiro entre `-100` (cima) e `100` (baixo).
- `{"a":[0,0,0]}` ou `{"a":[1,0,0]}` retorna o respectivo analógico ao centro.

O pacote máximo tem 19 bytes, compatível com o payload BLE padrão. O movimento é limitado a um círculo e usa uma zona neutra de 12%, com intensidade proporcional fora dela. O app envia no máximo cerca de 30 amostras por segundo por analógico; o comando final de centro não é atrasado pelo limitador. Na fila Bluetooth, amostras pendentes do mesmo analógico são substituídas pela mais recente para evitar atraso em conexões lentas. Pressionamentos e solturas digitais são preservados.

O firmware precisa interpretar o campo `a` para que os jogos recebam os eixos; um firmware que entenda apenas `b`/`v` continuará recebendo os botões digitais, mas precisará dessa extensão para os analógicos. Este formato é o contrato inicial do app e deve ser ajustado se a equipe do console já tiver outro protocolo. Não foi validado em console físico.

O console deve manter o estado independente de cada botão para permitir combinações. Ao receber uma soltura, deve remover o botão do estado ativo. O firmware deve liberar todos os botões quando a conexão cair e implementar um watchdog para perda abrupta de comunicação; a página pode ser encerrada sem conseguir enviar a última soltura. Autenticação, autorização e criptografia da conexão Wi-Fi devem ser definidas na integração com o console; não exponha este protocolo de desenvolvimento diretamente à internet.

O app centraliza os analógicos e libera os botões ao perder foco, ocultar a aba, colocar o app nativo em segundo plano, cancelar um toque, abrir um modal, trocar de página ou desconectar manualmente. A tela de jogo é horizontal e mostra botões digitais e dois analógicos funcionais, com alvos de toque ampliados e sem carcaça decorativa. Conexão, histórico e preferências ficam em diálogos, acessíveis pela barra compacta. O histórico mostra o número de pressionamentos e a duração da sessão. Não há telemetria de bateria ou latência. Em telas muito estreitas (menos de 660 px), o botão de troca na barra alterna entre o analógico esquerdo e o direcional, mantendo o analógico direito e A/B/X/Y visíveis.

## Teclado

| Ação | Teclas |
| --- | --- |
| Direcional | Setas ou W A S D |
| Analógico L ou R | Focar o analógico com Tab e usar as setas |
| Centralizar analógico | Soltar o toque/tecla, Home ou Escape |
| A / B / X / Y | K / L / J / I |
| L1 / R1 | Q / E |
| L2 / R2 | 1 / 3 |
| Start / Select | Enter / Shift |

## Estrutura

- `src/App.tsx`: interface, demonstração, teclado, toque e sessões.
- `src/connection.ts`: seleção do transporte, Web Bluetooth e WebSocket.
- `src/native-bluetooth.ts`: transporte BLE GATT nativo com fila de escrita.
- `src/platform.ts`: feedback tátil e ciclo de vida com Capacitor.
- `src/protocol.ts`: comandos digitais, eixos, normalização do arraste e UUIDs.
- `src/AnalogStick.tsx`: toque, arraste, captura de ponteiro e teclado dos analógicos.
- `src/write-queue.ts`: serialização Bluetooth e consolidação de amostras de eixos.
- `capacitor.config.ts`: identidade do app, ativos web e configuração nativa.
- `android/` e `ios/`: projetos nativos gerados pelo Capacitor.
- `src/style.css`: interface responsiva e gamepad.
- `src/controls.css`: layouts selecionáveis de Arcarini, Super Nintendo e Nintendinho.
- `src/control-preferences.ts`: modelos, botões disponíveis, validação e persistência de gestos.
- `src/GesturePad.tsx`: reconhecimento de deslizes, toques e toques longos.
- `src/retro.css`: tema 8-bit, tipografia pixelada, neutros NES e cores de ação do Super Nintendo.
- `tests/`: verificações de interação e transporte.

Para integração final com o hardware, confirme os UUIDs BLE, endereço WebSocket e protocolo de entrada com a equipe do console. A conexão com um console físico ainda precisa ser validada.


## Modelos e gestos na tela

Use o ícone de gamepad na barra ou **Configurações → Modelo de controle** para escolher:

- **Arcarini**: dois analógicos, direcional, A/B/X/Y, L1/L2/R1/R2, Start e Select.
- **Super Nintendo**: direcional, A/B/X/Y, L/R, Start e Select. L/R usam os comandos `L1` e `R1` no protocolo.
- **Nintendinho**: direcional, A/B, Start e Select.

A troca de modelo libera todos os comandos ativos. Teclas de botões ausentes no modelo são ignoradas, e não são enviados eixos nos modelos clássicos. A escolha é salva no navegador.

No ícone de mão ou em **Configurações → Gestos na tela**, ative a área de gestos e escolha as ações de cada deslize, toque e toque longo. Por padrão, deslizar controla as quatro direções, toque aciona A e toque longo mantém B. A distância do deslize é ajustável entre 20 e 100 px, e o toque longo entre 250 e 800 ms. É possível definir um gesto como **Sem ação**.

- Deslize e mantenha o dedo para manter a direção/ação; solte para liberar.
- Mover em outra direção libera a ação anterior antes de pressionar a nova.
- Toques rápidos enviam um pressionamento e uma soltura após 100 ms.
- Toques longos mantêm o botão pressionado até soltar ou cancelar.
- A área de gestos aceita um dedo por vez e pode ser combinada com outros dedos nos botões de ação.
- Cancelamento do toque, perda de foco, rotação, abertura de configurações, troca de modelo e desconexão liberam as ações.
- Os mapeamentos oferecem apenas botões do modelo atual. Ao trocar para um modelo que não tenha um botão mapeado, esse gesto passa para **Sem ação**.

Os gestos são reconhecidos localmente e usam os mesmos comandos digitais do protocolo existente. Não usam câmera nem sensores de movimento. As preferências ficam em `arcarini-controls` no armazenamento local, separadas do endereço/UUIDs da conexão.

## Visual retrô

O controle mantém a identidade arcarini com uma estética 8-bit: base cinza clara, barra superior escura, detalhes vermelhos e fonte pixelada local. Os botões seguem a disposição do Super Nintendo: X azul acima, Y verde à esquerda, A vermelho à direita e B amarelo abaixo. Os dois analógicos continuam independentes e respondem ao arraste e ao multitoque.

## Web + Capacitor

O app continua sendo web e pode ser publicado como site estático a partir de `dist/`. O Capacitor empacota os mesmos arquivos para Android e iOS. Os projetos nativos usam o identificador inicial `com.arcarini.controller`; ajuste-o antes de publicar nas lojas, se necessário.

```sh
# Compilar a web e copiar ativos/configuração/plugins para Android e iOS
npm run cap:sync

# Sincronizar e abrir o Android Studio
npm run android

# Sincronizar e abrir o Xcode (em um Mac)
npm run ios
```

Os projetos já estão adicionados. Não é preciso executar `cap add` novamente. Sempre rode `npm run cap:sync` após alterar a web ou instalar um plugin. A configuração não define `server.url`: o aplicativo utiliza os ativos locais compilados, sem depender do servidor de desenvolvimento.

### Requisitos para compilar para aparelhos

- Node.js 22 ou superior.
- Android: Android Studio, JDK 21 e Android SDK 36, conforme `android/variables.gradle`. Use o Android Studio para selecionar um dispositivo/emulador e executar, gerar APK de depuração ou assinar o pacote de distribuição.
- iOS: macOS, Xcode compatível com Capacitor 8 e assinatura Apple para instalar em aparelho. O projeto usa Swift Package Manager; abra `ios/App/App.xcodeproj`. Bluetooth precisa ser validado em iPhone físico, pois não está disponível no simulador iOS.

Neste ambiente foram verificados a compilação web, a sincronização dos dois projetos e os testes de interface e dos adaptadores nativos com mocks. APK/IPA e conexão BLE em aparelho físico não foram compilados ou validados: o ambiente não dispõe de Android SDK nem macOS/Xcode.

### Comportamento nativo

- A seleção do transporte é automática: navegador usa Web Bluetooth, aplicativo usa BLE nativo.
- No Android 12+, o app solicita acesso a dispositivos próximos, sem usar a varredura para localização. Android 11 e anteriores podem pedir localização para a varredura BLE, conforme exigência do sistema.
- No iOS estão incluídas as descrições de uso de Bluetooth e rede local. As permissões só são solicitadas quando a funcionalidade é utilizada.
- Para consoles locais com `ws://`, Android permite tráfego sem TLS e iOS inclui a exceção ATS para conteúdo da WebView e rede local. Prefira `wss://` com certificado confiável quando o console oferecer TLS.
- A resposta tátil usa Haptics nativo; na web usa `navigator.vibrate` quando disponível.
- O evento nativo `appStateChange` libera os botões ao ir para segundo plano. Não há modo de execução Bluetooth em background; o console ainda precisa do watchdog descrito no protocolo.
- A interface respeita as áreas seguras da tela para recortes, barras do sistema e indicador de início. Android e iOS estão configurados para orientação horizontal.
- Na web, telas verticais de até 900 px de largura mostram uma indicação para girar o aparelho. O botão de tela cheia tenta bloquear a orientação horizontal quando o navegador permite; Safari e outros navegadores podem exigir a rotação manual.
- Ao mudar de orientação, o app libera todas as entradas. Toques simultâneos permitem combinar direcional e ações.


## Publicação no GitHub Pages

O controle é publicado em uma subpasta do site existente: `https://pedrobarberini.github.io/Arcarini-Site-Projeto/controle/`. Os caminhos dos ativos são relativos para funcionar também no Capacitor.

A partir da raiz do repositório, execute `npm ci` e `npm run deploy:controle` para instalar as dependências do controle, compilá-lo e atualizar somente a subpasta `controle` da branch `gh-pages`. O script usa `--add` para preservar o restante do site. O deploy do site principal também mantém essa subpasta.
