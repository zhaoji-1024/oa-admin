import Mock from 'mockjs'
import './employee'

// 模拟 200~600ms 网络延迟，让 loading 效果更真实
Mock.setup({ timeout: '200-600' })