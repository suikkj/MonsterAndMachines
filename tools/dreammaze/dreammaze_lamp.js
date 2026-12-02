// priority: 0
// ============================================================================
//  DreamMaze — lampada da expedicao (acesa / queimada)
//
//  Bloco proprio com lightLevel 15 e uma variante apagada. O script
//  dreammaze_horror.js troca um pelo outro: e o "apaga a luz" de verdade,
//  em vez de remover tocha.
//
//  Roda em startup_scripts -> exige REINICIAR o servidor para registrar.
//  Texturas: kubejs/assets/dreammaze/textures/block/lamp_on.png / lamp_off.png
// ============================================================================
(function () {

  StartupEvents.registry('block', function (event) {

    event.create('dreammaze:lamp_on')
      .displayName('Lâmpada da Expedição')
      .fullBlock(true)
      .soundType('glass')
      .hardness(0.3)
      .lightLevel(1.0)
      .unbreakable()
      .noDrops()
      .noItem()

    event.create('dreammaze:lamp_off')
      .displayName('Lâmpada Queimada')
      .fullBlock(true)
      .soundType('glass')
      .hardness(0.3)
      .unbreakable()
      .noDrops()
      .noItem()

  })

  console.info('[DreamMaze] blocos de lampada registrados (lamp_on / lamp_off)')

})()
