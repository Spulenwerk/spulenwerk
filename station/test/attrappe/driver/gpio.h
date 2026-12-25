#pragma once
#include <cstdint>
typedef int gpio_num_t;
enum { GPIO_MODE_INPUT_OUTPUT_OD, GPIO_PULLUP_ENABLE };
struct gpio_config_t { uint64_t pin_bit_mask; int mode, pull_up_en, pull_down_en, intr_type; };
inline int gpio_config(const gpio_config_t*) { return 0; }
int gpio_get_level(gpio_num_t p); int gpio_set_level(gpio_num_t p, uint32_t v);
