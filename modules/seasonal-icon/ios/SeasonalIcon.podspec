Pod::Spec.new do |s|
  s.name           = 'SeasonalIcon'
  s.version        = '1.0.0'
  s.summary        = 'Native launcher icon switching for seasonal app icons.'
  s.description    = 'Changes between pre-bundled launcher icons on iOS and Android.'
  s.license        = { :type => 'MIT' }
  s.author         = 'Trellisco'
  s.homepage       = 'https://trellisco.in'
  s.platforms      = { :ios => '15.1' }
  s.source         = { :git => 'https://trellisco.in', :tag => s.version.to_s }
  s.static_framework = true
  s.dependency 'ExpoModulesCore'
  s.source_files = '*.swift'
end
