const fs = require('node:fs')
const path = require('node:path')
const ts = require('typescript')

// 在 Node 中执行组件实际的 setup 逻辑，允许测试替换网络和 DOM。
module.exports = function compile(file, fields = '') {
  const source = fs.readFileSync(path.join(__dirname, '..', 'src', file), 'utf8')
  const code = fields ? source.split('<script setup lang="ts">')[1].split('</script>')[0] + '\nexport {' + fields + '}' : source
  return ts.transpileModule(code, {
    compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 }
  }).outputText
}
